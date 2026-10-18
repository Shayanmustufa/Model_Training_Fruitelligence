"""Focused contract checks for the nine-class fruit result and unchanged gate order."""

import asyncio
import io
import unittest

import numpy as np
import torch
from fastapi import UploadFile
from PIL import Image

import main


class FruitQualityTests(unittest.TestCase):
    @staticmethod
    def sample_upload():
        image = Image.new("RGB", (32, 32), "green")
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        return UploadFile(file=io.BytesIO(buffer.getvalue()), filename="sample.png")

    def test_joint_scores_keep_identity_and_quality_separate(self):
        for fruit_index, fruit in enumerate(main.FRUIT_CLASS_NAMES):
            for quality_index, label in enumerate(main.FRUIT_QUALITY_NAMES):
                scores = np.full((1, 9), 0.01, dtype=np.float32)
                scores[0, fruit_index * 3 + quality_index] = 0.92
                identity, confidence, all_fruits, quality = main.summarize_fruit_quality(scores)
                self.assertEqual(identity, fruit)
                self.assertEqual(quality["label"], label)
                self.assertAlmostEqual(sum(all_fruits.values()), 100, delta=0.02)
                self.assertGreater(confidence, 90)

    def test_invalid_model_output_fails_closed(self):
        for scores in (np.zeros((1, 9)), np.full((1, 9), np.nan), np.zeros((1, 3))):
            with self.assertRaises(ValueError):
                main.summarize_fruit_quality(scores)

    def test_gate_rejection_skips_quality_model(self):
        class RejectGate:
            def __call__(self, tensor):
                return torch.tensor([-20.0])

        class MustNotRun:
            def run(self, *_args):
                raise AssertionError("quality inference ran after gate rejection")

        old_state = main.app_state.copy()
        try:
            main.app_state.clear()
            main.app_state.update({
                "device": torch.device("cpu"),
                "fruit_gate": RejectGate(),
                "t_fruit_gate": main.FRUIT_GATE_THRESHOLD,
                "fruit_model": {"session": MustNotRun(), "input_name": "input_0"},
            })
            response = asyncio.run(main.classify_fruits(self.sample_upload()))
            self.assertFalse(response["is_fruit"])
            self.assertIsNone(response["quality"])
        finally:
            main.app_state.clear()
            main.app_state.update(old_state)

    def test_accepted_image_returns_independent_quality(self):
        class AcceptGate:
            def __call__(self, tensor):
                return torch.tensor([20.0])

        class MockSession:
            def run(self, *_args):
                values = np.full((1, 9), 0.01, dtype=np.float32)
                values[0, 5] = 0.92  # Banana, Rotten
                return [values]

        old_state = main.app_state.copy()
        try:
            main.app_state.clear()
            main.app_state.update({
                "device": torch.device("cpu"),
                "fruit_gate": AcceptGate(),
                "t_fruit_gate": main.FRUIT_GATE_THRESHOLD,
                "fruit_model": {"session": MockSession(), "input_name": "input_0"},
            })
            response = asyncio.run(main.classify_fruits(self.sample_upload()))
            self.assertTrue(response["is_fruit"])
            self.assertEqual(response["variety"], "Banana")
            self.assertEqual(response["quality"]["label"], "Rotten")
            self.assertGreater(response["confidence"], 90)
        finally:
            main.app_state.clear()
            main.app_state.update(old_state)


if __name__ == "__main__":
    unittest.main()
