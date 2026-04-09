# CodeLens AI

**A study tool for students learning algorithm analysis, Big-O notation, and code optimization.**

Paste any code snippet and get an instant breakdown of its complexity, a live growth chart, improvement suggestions, and a tutor-style conversation — all powered by Google Gemini.

---

## Why It Exists

Textbooks show static Big-O tables. Online judges give you pass/fail. Neither one explains *why* your nested loop is slow or shows you what O(n²) looks like compared to O(log n) on a real chart.

CodeLens AI fills that gap. It's built to feel like talking to a CS tutor — not reading a reference page.

---

## Features

- **Complexity analysis** — time & space complexity with a plain-English reason
- **Big-O growth chart** — all curves plotted together, yours highlighted
- **Pattern detection** — spots nested loops, recursion, hash tables, and more
- **Improvement suggestions** — concrete rewrites with expected complexity gains
- **Optimize mode** — full before/after rewrite with a comparison table
- **Learning resources** — videos, articles, and docs rendered as clickable cards
- **Dynamic follow-ups** — ask anything; get formatted answers with markdown, code examples, resource cards, and suggested next questions
- **Chat history** — all conversations saved and searchable

---

## Setup

### 1. Install dependencies

```bash
pip install -r requirements.txt
```

### 2. Add your Gemini API key

Create a `.env` file in the project root:

```
GEMINI_API_KEY=your_key_here
```

Get a free key at [https://aistudio.google.com](https://aistudio.google.com).

### 3. Run

```bash
python app.py
```

Open [http://localhost:5000](http://localhost:5000).

---

## Demo Walkthrough

### 1. Analyze some code

On the home screen, click one of the example chips or paste your own code. Leave the toggle on **Explain** and hit Send.

You'll get:
- Complexity badges — `⏱ Time: O(n²)` / `💾 Space: O(1)`
- A reason explaining exactly why
- Detected pattern tags
- A chart showing your algorithm's curve against all common Big-O classes
- Improvement suggestions with expected gains
- Resource links
- An improved code block with a copy button

### 2. Ask a follow-up

Type a question like *"Why does the nested loop cause O(n²)?"* or just click one of the **suggested question chips** below the response.

You'll get a formatted answer with bold text, inline code, bullet lists, and optionally resource cards or a code example — plus a fresh set of chips for your next question.

### 3. Ask for resources

Try: *"Can you send me some videos on Big-O notation?"*

Resources render as cards — not a plain text list — each showing the type (video/article/docs), title, a description, and an external link.

### 4. Switch to Optimize mode

Flip the **Explain / Optimize** toggle and send code. You'll get:
- A before/after complexity comparison table
- The key changes made
- The fully rewritten code with a copy button

### 5. Search past chats

Click the search icon in the sidebar and type any keyword — it searches across all your conversation history and jumps you back to the right chat.

---

## Project Structure

```
├── app.py                  # Flask server, Gemini integration, API routes
├── database.py             # SQLite wrapper — chats and messages
├── requirements.txt        # Python dependencies
├── templates/
│   └── index.html          # Single-page HTML shell
└── static/
    ├── css/style.css       # All styling, dark/light themes
    └── js/app.js           # All frontend logic
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Your Google Gemini API key |
| `SECRET_KEY` | No | Flask session secret (defaults to a dev key) |

---

## Notes

- Resource URLs are AI-generated — always verify before visiting
- On the free Gemini tier, rapid requests may hit rate limits; the app retries automatically
- No authentication — this is a local single-user tool
- Syntax highlighting defaults to Python; Highlight.js auto-detects other languages
