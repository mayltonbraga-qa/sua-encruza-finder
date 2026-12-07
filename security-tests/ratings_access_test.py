"""Live ratings privacy regression tests; credentials come only from environment.

Run with two disposable test accounts and RATING_TEST_* variables. Never use
real customer accounts. Only the fixture inserted here is deleted afterwards.
"""
import os
import unittest

import requests


class RatingsAccessTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = os.environ["RATING_TEST_URL"] + "/rest/v1"
        cls.key = os.environ["RATING_TEST_PUBLISHABLE_KEY"]
        cls.owner_token = os.environ["RATING_TEST_OWNER_TOKEN"]
        cls.other_token = os.environ["RATING_TEST_OTHER_TOKEN"]
        cls.owner_id = os.environ["RATING_TEST_OWNER_ID"]
        cls.node = 9000000000001
        response = cls.call("POST", "/ratings", cls.owner_token, json={
            "user_id": cls.owner_id,
            "osm_node_id": cls.node,
            "rating": 4,
            "comment": "Avaliação temporária de teste de privacidade",
        }, headers={"Prefer": "return=representation"})
        if response.status_code != 201:
            raise AssertionError(f"Fixture creation failed: {response.status_code}")
        cls.row_id = response.json()[0]["id"]

    @classmethod
    def call(cls, method, path, token=None, **kwargs):
        headers = {"apikey": cls.key, "Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        headers.update(kwargs.pop("headers", {}))
        return requests.request(method, cls.base + path, headers=headers, timeout=30, **kwargs)

    @classmethod
    def tearDownClass(cls):
        response = cls.call("DELETE", f"/ratings?id=eq.{cls.row_id}", cls.owner_token)
        if response.status_code != 204:
            raise AssertionError(f"Fixture cleanup failed: {response.status_code}")

    def test_anonymous_cannot_read_raw_author_data(self):
        response = self.call("GET", f"/ratings?id=eq.{self.row_id}&select=*" )
        self.assertIn(response.status_code, [401, 403])

    def test_other_user_cannot_read_raw_author_data(self):
        response = self.call("GET", f"/ratings?id=eq.{self.row_id}&select=*", self.other_token)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), [])

    def test_owner_can_read_own_rating(self):
        response = self.call("GET", f"/ratings?id=eq.{self.row_id}&select=*", self.owner_token)
        self.assertEqual(response.status_code, 200)
        rows = response.json()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["user_id"], self.owner_id)
        self.assertEqual(rows[0]["rating"], 4)

    def test_public_reviews_exclude_author_fields(self):
        for token in [None, self.other_token]:
            response = self.call("POST", "/rpc/get_public_ratings", token,
                                 json={"_osm_node_id": self.node})
            self.assertEqual(response.status_code, 200)
            rows = response.json()
            fixture = next(row for row in rows if row["id"] == self.row_id)
            self.assertEqual(set(fixture), {"id", "rating", "comment", "created_at"})
            self.assertEqual(fixture["rating"], 4)

    def test_public_reviews_are_scoped_to_requested_crossing(self):
        response = self.call("POST", "/rpc/get_public_ratings",
                             json={"_osm_node_id": self.node + 1})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(self.row_id, [row["id"] for row in response.json()])


if __name__ == "__main__":
    unittest.main()