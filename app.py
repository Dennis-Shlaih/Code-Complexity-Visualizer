import json
import os
import re
import time

from google import genai
from google.genai import types
from database import Database
from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "dev-secret-key-change-me")
db = Database()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
MODEL = "gemini-2.5-flash-lite"

# ---------------------------------------------------------------------------
# System prompts
# ---------------------------------------------------------------------------

ANALYSIS_SYSTEM_PROMPT = """You are an expert computer science professor specializing in algorithm analysis.
The user is a student learning about software, code runtime, memory usage, and code improvement.

When the user provides CODE, analyze it and return ONLY valid JSON matching this EXACT schema:

{
  "type": "analysis",
  "analysis": {
    "time_complexity": "O(...)",
    "space_complexity": "O(...)",
    "complexity_reason": "...",
    "algorithm_type": "...",
    "detected_patterns": ["nested_loops", "recursion", "hash_table", ...]
  },
  "visualization": {
    "input_growth": "linear | quadratic | logarithmic | exponential | constant",
    "dominant_operation": "...",
    "loop_depth": 0,
    "estimated_steps_formula": "..."
  },
  "improvements": [
    {
      "title": "...",
      "description": "...",
      "expected_time_complexity": "O(...)",
      "expected_space_complexity": "O(...)"
    }
  ],
  "resources": [
    {
      "topic": "...",
      "url": "...",
      "type": "video | article | documentation"
    }
  ],
  "improved_code": {
    "explanation": "...",
    "code": "..."
  }
}

When the user asks a FOLLOW-UP QUESTION or sends a non-code message, return ONLY:

{
  "type": "message",
  "message": "Your explanation — supports **bold**, `inline code`, and bullet lists (- item)",
  "resources": [
    {
      "topic": "Resource Title",
      "url": "https://...",
      "type": "video | article | documentation",
      "description": "One-sentence summary of what this resource covers"
    }
  ],
  "code_example": {
    "language": "python",
    "code": "...",
    "explanation": "What this example demonstrates"
  },
  "follow_up_suggestions": ["Natural next question 1?", "Natural next question 2?", "Natural next question 3?"]
}

IMPORTANT RULES:
- Always return ONLY valid JSON — no markdown, no extra text outside the JSON.
- "resources": include ONLY when recommending learning materials; provide real URLs (YouTube, MDN, GeeksForGeeks).
- "code_example": include ONLY when a snippet would clarify your explanation.
- "follow_up_suggestions": always include 2–3 short questions the student might naturally ask next.
- "message": use **bold**, `inline code`, and "- item" bullet lists for clarity.
- All fields except "type" and "message" are optional.
- Maintain awareness of the conversation history when answering follow-up questions."""

OPTIMIZE_SYSTEM_PROMPT = """You are an expert computer science professor specializing in algorithm optimization.
The user wants the most efficient version of their code.

When the user provides CODE, return ONLY valid JSON matching this EXACT schema:

{
  "type": "optimize",
  "optimized": {
    "time_complexity": "O(...)",
    "space_complexity": "O(...)",
    "explanation": "...",
    "code": "...",
    "key_changes": ["...", "..."]
  },
  "comparison": {
    "original_time": "O(...)",
    "original_space": "O(...)",
    "optimized_time": "O(...)",
    "optimized_space": "O(...)",
    "improvement_summary": "..."
  }
}

When the user asks a FOLLOW-UP QUESTION or sends a non-code message, return ONLY:

{
  "type": "message",
  "message": "Your explanation — supports **bold**, `inline code`, and bullet lists (- item)",
  "resources": [
    {
      "topic": "Resource Title",
      "url": "https://...",
      "type": "video | article | documentation",
      "description": "One-sentence summary of what this resource covers"
    }
  ],
  "code_example": {
    "language": "python",
    "code": "...",
    "explanation": "What this example demonstrates"
  },
  "follow_up_suggestions": ["Natural next question 1?", "Natural next question 2?", "Natural next question 3?"]
}

IMPORTANT RULES:
- Always return ONLY valid JSON — no markdown, no extra text outside the JSON.
- "resources": include ONLY when recommending learning materials; provide real URLs (YouTube, MDN, GeeksForGeeks).
- "code_example": include ONLY when a snippet would clarify your explanation.
- "follow_up_suggestions": always include 2–3 short questions the student might naturally ask next.
- "message": use **bold**, `inline code`, and "- item" bullet lists for clarity.
- All fields except "type" and "message" are optional.
- Focus on the single best optimization.
- Maintain awareness of conversation history for follow-up questions."""


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def extract_json(text: str) -> str:
    """Strip markdown fences and extract the first JSON object."""
    text = text.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if match:
        return match.group(1).strip()
    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        return match.group(0)
    return text


def build_gemini_history(messages: list) -> list:
    """Convert DB messages into google.genai Content history format."""
    history = []
    for msg in messages:
        role = "user" if msg["role"] == "user" else "model"
        history.append(
            types.Content(
                role=role,
                parts=[types.Part(text=msg["content"])]
            )
        )
    return history


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/chats", methods=["GET"])
def get_chats():
    return jsonify(db.get_all_chats())


@app.route("/api/chats/new", methods=["POST"])
def new_chat():
    data = request.json or {}
    title = data.get("title", "New Chat")
    chat_id = db.create_chat(title)
    return jsonify({"id": chat_id, "title": title})


@app.route("/api/chats/<int:chat_id>", methods=["GET"])
def get_chat_messages(chat_id):
    return jsonify(db.get_messages(chat_id))


@app.route("/api/chats/<int:chat_id>", methods=["DELETE"])
def delete_chat(chat_id):
    db.delete_chat(chat_id)
    return jsonify({"success": True})


@app.route("/api/chats/<int:chat_id>/title", methods=["PUT"])
def update_title(chat_id):
    data = request.json or {}
    db.update_chat_title(chat_id, data.get("title", "Untitled"))
    return jsonify({"success": True})


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.json or {}
    chat_id    = data.get("chat_id")
    message    = data.get("message", "").strip()
    mode       = data.get("mode", "analysis")
    file_content = data.get("file_content")
    file_type    = data.get("file_type")
    file_name    = data.get("file_name")

    if not chat_id:
        return jsonify({"error": "chat_id is required"}), 400

    # Build stored message text
    if file_content and file_type == "text":
        stored_message = f"{message}\n\n```\n{file_content}\n```" if message else f"```\n{file_content}\n```"
    else:
        stored_message = message

    # Persist user message
    db.save_message(chat_id, "user", stored_message, file_name=file_name, mode=mode)

    # Auto-title after first message
    all_msgs = db.get_messages(chat_id)
    if len(all_msgs) == 1:
        short = (stored_message[:45] + "…") if len(stored_message) > 45 else stored_message
        db.update_chat_title(chat_id, short)

    try:
        system_prompt = ANALYSIS_SYSTEM_PROMPT if mode == "analysis" else OPTIMIZE_SYSTEM_PROMPT

        # Build history excluding the message we just saved
        history_msgs = db.get_messages(chat_id)[:-1]
        gemini_history = build_gemini_history(history_msgs)

        # Build current message parts
        current_parts = []
        if file_content and file_type == "image":
            if "," in file_content:
                header, b64data = file_content.split(",", 1)
                mime = header.split(":")[1].split(";")[0]
            else:
                b64data = file_content
                mime = "image/png"
            current_parts.append(
                types.Part(
                    inline_data=types.Blob(mime_type=mime, data=b64data)
                )
            )

        current_parts.append(
            types.Part(text=stored_message or "Please analyze this code.")
        )

        # Create chat session with history
        chat_session = client.chats.create(
            model=MODEL,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
            ),
            history=gemini_history,
        )

        # Retry up to 3 times on 429 rate-limit errors
        raw_text = None
        for attempt in range(3):
            try:
                response = chat_session.send_message(current_parts)
                raw_text = response.text
                break
            except Exception as exc:
                if "429" in str(exc) and attempt < 2:
                    time.sleep(20 * (attempt + 1))
                else:
                    raise

        # Parse JSON
        parsed = None
        try:
            json_str = extract_json(raw_text)
            parsed = json.loads(json_str)
        except Exception:
            parsed = {"type": "message", "message": raw_text}

        # Persist assistant response
        db.save_message(chat_id, "assistant", raw_text, parsed_data=parsed, mode=mode)

        # Update chat title from analysis type
        if parsed and parsed.get("type") == "analysis":
            algo = (parsed.get("analysis") or {}).get("algorithm_type", "")
            if algo:
                db.update_chat_title(chat_id, f"{algo[:40]} analysis")

        return jsonify({"parsed": parsed, "mode": mode})

    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/search", methods=["GET"])
def search():
    query = request.args.get("q", "").strip()
    if not query:
        return jsonify([])
    return jsonify(db.search_messages(query))


if __name__ == "__main__":
    app.run(debug=True, port=5000)