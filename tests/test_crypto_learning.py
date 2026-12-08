import unittest
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from api.crypto_learning import create_crypto_learning_router, learning_course


class CryptoLearningTests(unittest.TestCase):
    def client(self, authorize):
        app = FastAPI()
        app.include_router(create_crypto_learning_router(authorize))
        return TestClient(app)

    def test_unauthenticated_request_cannot_read_course_even_on_localhost(self):
        def deny(request):
            raise HTTPException(status_code=401)
        with patch("api.crypto_learning.learning_course") as load:
            response = self.client(deny).get("/api/crypto/learning/futures", headers={"Host": "localhost:5555"})
            self.assertEqual(response.status_code, 401)
            load.assert_not_called()

    def test_authenticated_read_is_private_and_does_not_accept_answers(self):
        client = self.client(lambda request: {"id": "test-member"})
        response = client.get("/api/crypto/learning/futures")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "private, no-store")
        self.assertEqual(response.headers["vary"], "Cookie")
        history = response.json()["history"]
        self.assertEqual(history["symbol"], "BTCUSDT")
        self.assertEqual(len(history["candles"]), 336)
        self.assertEqual(history["candles"][-1]["date"], "2024-08-31")
        self.assertEqual(client.post("/api/crypto/learning/futures", json={"answer": "a"}).status_code, 405)

    def test_migration_has_complete_directory_and_valid_exercises_without_articles(self):
        course = learning_course()
        self.assertEqual(len(course["chapters"]), 5)
        lessons = [lesson for chapter in course["chapters"] for lesson in chapter["lessons"]]
        self.assertEqual(len(lessons), 26)
        self.assertEqual(len(set(lesson["id"] for lesson in lessons)), 26)
        self.assertEqual(sum(lesson["isQuickPath"] for lesson in lessons), 8)
        self.assertEqual([lesson["order"] for lesson in lessons], list(range(1, 27)))
        for lesson in lessons:
            self.assertNotIn("deepDive", lesson)
            self.assertNotIn("explanation", lesson)
            self.assertEqual([quiz["kind"] for quiz in lesson["quizzes"]], ["concept", "scenario", "boundary"])
            for quiz in lesson["quizzes"]:
                self.assertIn(quiz["correctOptionId"], [option["id"] for option in quiz["options"]])
                self.assertTrue(quiz["correctExplanation"])
                self.assertTrue(quiz["incorrectExplanation"])
