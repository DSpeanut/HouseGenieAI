from groq import Groq
from dotenv import load_dotenv
import os
import logging
import json

logger = logging.getLogger(__name__)


def make_llm_request(client, messages):
    """Make a request to Groq API"""
    try:
        print("openai agent ready")
        response = client.responses.create(
            model="o4-mini",
            input = messages
        )
        return response.output_text
    except Exception as e:
        logger.error(f"Error in Groq request: {str(e)}")
        raise


def make_groq_request(client, messages, model="openai/gpt-oss-120b", temperature=0.2, max_tokens=1024,
                      reasoning_effort=None, json_mode=False):
    """Make a request to Groq API"""
    try:
        options = {}
        if reasoning_effort:
            options['reasoning_effort'] = reasoning_effort
        if json_mode:
            options['response_format'] = {'type': 'json_object'}

        chat_completion = client.chat.completions.create(
            messages=messages,
            model=model,
            temperature=temperature,
            max_tokens=max_tokens,
            top_p=1,
            stream=False,
            **options
        )
        return chat_completion.choices[0].message.content
    except Exception as e:
        logger.error(f"Error in Groq request: {str(e)}")
        raise
