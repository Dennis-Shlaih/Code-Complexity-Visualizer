import sqlite3
import json

class Database:
    def __init__(self, db_path="chats.db"):
        self.db_path = db_path
        self._init_db()

    def _get_conn(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_conn() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chats (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT DEFAULT 'New Chat',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chat_id INTEGER NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    parsed_data TEXT,
                    file_name TEXT,
                    mode TEXT DEFAULT 'analysis',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
                )
            """
            )
            conn.commit()

    def create_chat(self, title="New Chat"):
        with self._get_conn() as conn:
            cursor = conn.execute("INSERT INTO chats (title) VALUES (?)", (title,))
            conn.commit()
            return cursor.lastrowid

    def get_all_chats(self):
        with self._get_conn() as conn:
            rows = conn.execute(
                "SELECT * FROM chats ORDER BY updated_at DESC"
            ).fetchall()
            return [dict(row) for row in rows]

    def update_chat_title(self, chat_id, title):
        with self._get_conn() as conn:
            conn.execute(
                "UPDATE chats SET title=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (title, chat_id),
            )
            conn.commit()

    def delete_chat(self, chat_id):
        with self._get_conn() as conn:
            conn.execute("DELETE FROM messages WHERE chat_id=?", (chat_id,))
            conn.execute("DELETE FROM chats WHERE id=?", (chat_id,))
            conn.commit()

    def get_messages(self, chat_id):
        with self._get_conn() as conn:
            rows = conn.execute(
                "SELECT * FROM messages WHERE chat_id=? ORDER BY created_at ASC",
                (chat_id,),
            ).fetchall()
            result = []
            for row in rows:
                msg = dict(row)
                if msg.get("parsed_data"):
                    try:
                        msg["parsed_data"] = json.loads(msg["parsed_data"])
                    except Exception:
                        msg["parsed_data"] = None
                result.append(msg)
            return result

    def save_message(self, chat_id, role, content, parsed_data=None, file_name=None, mode="analysis"):
        parsed_str = json.dumps(parsed_data) if parsed_data else None
        with self._get_conn() as conn:
            conn.execute(
                """INSERT INTO messages (chat_id, role, content, parsed_data, file_name, mode)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (chat_id, role, content, parsed_str, file_name, mode),
            )
            conn.execute(
                "UPDATE chats SET updated_at=CURRENT_TIMESTAMP WHERE id=?",
                (chat_id,),
            )
            conn.commit()

    def search_messages(self, query):
        with self._get_conn() as conn:
            rows = conn.execute(
                """SELECT m.id, m.chat_id, m.role, m.content, m.created_at, c.title as chat_title
                   FROM messages m
                   JOIN chats c ON m.chat_id = c.id
                   WHERE m.content LIKE ?
                   ORDER BY m.created_at DESC
                   LIMIT 50""",
                (f"%{query}%",),
            ).fetchall()
            return [dict(row) for row in rows]