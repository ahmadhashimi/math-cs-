import importlib.util
import sqlite3
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("knowledge", Path(__file__).with_name("knowledge.py"))
knowledge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(knowledge)

class KnowledgeTests(unittest.TestCase):
    def test_chunk_boundaries(self):
        parts = list(knowledge.chunks(["first", "second", "third"], 12))
        self.assertEqual(parts, ["first", "second", "third"])

    def test_long_block(self):
        parts = list(knowledge.chunks(["a " * 500], 50))
        self.assertTrue(parts)
        self.assertTrue(all(len(p) <= 50 for p in parts))
        self.assertEqual(sum(len(p.split()) for p in parts), 500)

    def test_retrieval(self):
        db = knowledge.open_db(Path(":memory:"))
        try:
            db.execute("INSERT INTO passages VALUES (?, ?, ?, ?, ?)",
                       ("abc", "Arithmetic", 12, 1, "Whole numbers and place value"))
            db.execute("INSERT INTO passages VALUES (?, ?, ?, ?, ?)",
                       ("def", "Calculus", 5, 1, "Derivative of a function"))
            results = knowledge.search(db, "place value", 5)
            self.assertEqual(len(results), 1)
            self.assertEqual(results[0]["pdf_page"], 12)
            self.assertEqual(knowledge.search(db, "' OR *", 5), [])
        finally:
            db.close()

if __name__ == "__main__":
    unittest.main()
