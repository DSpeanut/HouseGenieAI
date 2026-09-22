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


def make_groq_request(client, messages, model="openai/gpt-oss-120b", temperature=0.2):
    """Make a request to Groq API"""
    try:
        chat_completion = client.chat.completions.create(
            messages=messages,
            model=model,
            temperature=temperature,
            max_tokens=1024,
            top_p=1,
            stream=False
        )
        return chat_completion.choices[0].message.content
    except Exception as e:
        logger.error(f"Error in Groq request: {str(e)}")
        raise