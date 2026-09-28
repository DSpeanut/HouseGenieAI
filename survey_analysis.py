import json
import logging
import re

from llm_agent import make_groq_request

logger = logging.getLogger(__name__)

# Groq's free tier allows ~8k tokens a minute, so keep each request well under that
# (~4 characters per token)
SINGLE_PASS_CHARS = 16000
SECTION_CHARS = 12000
QA_CHUNK_CHARS = 2000
QA_CHUNKS = 4

POSITIVE_WORDING = re.compile(
    r'\b(good|satisfactory|sound|reasonable|no (?:evidence|sign|significant))\b', re.IGNORECASE
)

STOPWORDS = {
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'from', 'how', 'i',
    'if', 'in', 'is', 'it', 'its', 'me', 'much', 'my', 'of', 'on', 'or', 'should', 'so', 'that',
    'the', 'there', 'this', 'to', 'was', 'what', 'when', 'where', 'which', 'who', 'why', 'will',
    'with', 'would', 'you', 'your', 'any', 'about', 'property', 'house', 'survey', 'report'
}


def load_prompt(name):
    with open('prompt.json', 'r') as file:
        return json.load(file)[name]


def fill_prompt(messages, **values):
    return [{**m, 'content': m['content'].format(**values)} for m in messages]


def clean_text(text):
    """Collapse the heavy whitespace PDF extraction leaves behind"""
    text = re.sub(r'[ \t]+', ' ', text)
    return re.sub(r'\n\s*\n+', '\n\n', text).strip()


def split_text(text, size, overlap=200):
    """Split text into chunks of about `size` characters, breaking on paragraph boundaries where possible"""
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            paragraph_break = text.rfind('\n\n', start + size // 2, end)
            if paragraph_break != -1:
                end = paragraph_break
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def parse_json(content):
    """Parse a JSON object from a model reply, tolerating code fences"""
    content = content.strip()
    content = re.sub(r'^```(?:json)?\s*|\s*```$', '', content)
    return json.loads(content)


def summarise_survey(client, report_text):
    """Build an executive summary of a survey report. Long reports are condensed section by
    section first, so each request stays within the rate limit."""
    text = clean_text(report_text)

    if len(text) > SINGLE_PASS_CHARS:
        sections = split_text(text, SECTION_CHARS)
        logger.debug(f"Condensing survey report in {len(sections)} sections")
        notes = []
        for i, section in enumerate(sections, 1):
            messages = fill_prompt(load_prompt('survey_notes_prompt'),
                                   section=section, part=i, total=len(sections))
            notes.append(make_groq_request(client, messages, max_tokens=1500, reasoning_effort='low'))
        text = '\n\n'.join(f"Notes on part {i}:\n{n}" for i, n in enumerate(notes, 1))

    messages = fill_prompt(load_prompt('survey_summary_prompt'), report=text)
    reply = make_groq_request(client, messages, max_tokens=4000, reasoning_effort='low', json_mode=True)
    summary = parse_json(reply)

    # The model tends to invent positives, so only keep them if the report actually praises something
    if not POSITIVE_WORDING.search(report_text):
        summary['positives'] = []
    return summary


def retrieve_chunks(report_text, question, k=QA_CHUNKS):
    """Pick the report chunks sharing the most keywords with the question"""
    chunks = split_text(clean_text(report_text), QA_CHUNK_CHARS)
    keywords = {w for w in re.findall(r'[a-z]{3,}', question.lower()) if w not in STOPWORDS}
    if not keywords:
        return chunks[:k]

    def score(chunk):
        words = re.findall(r'[a-z]{3,}', chunk.lower())
        # Match word stems loosely so "damp" finds "dampness" and "roofs" finds "roof"
        return sum(1 for w in words for kw in keywords if w.startswith(kw[:5]))

    ranked = sorted(range(len(chunks)), key=lambda i: score(chunks[i]), reverse=True)[:k]
    return [chunks[i] for i in sorted(ranked)]


def answer_question(client, report_text, question, history=None, summary=None):
    """Answer a question about the survey report from its most relevant sections"""
    text = clean_text(report_text)
    if len(text) <= SINGLE_PASS_CHARS // 2:
        context = text
    else:
        context = '\n\n---\n\n'.join(retrieve_chunks(text, question))

    overview = (summary or {}).get('overview') or 'not available'
    issues = '\n'.join(
        f"- {i.get('title')} ({i.get('urgency')}): {i.get('estimated_cost') or 'no estimate'}"
        for i in (summary or {}).get('issues', [])
    ) or 'not available'
    conversation = '\n'.join(
        f"{m['role'].capitalize()}: {m['content']}" for m in (history or [])[-6:]
    ) or 'none'

    messages = fill_prompt(load_prompt('survey_qa_prompt'), overview=overview, issues=issues, context=context,
                           conversation=conversation, question=question)
    return make_groq_request(client, messages, max_tokens=1200, reasoning_effort='low')
