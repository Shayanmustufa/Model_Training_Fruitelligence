import io
import os
import unittest
from unittest.mock import patch

import numpy as np
import torch
from fastapi import Response, UploadFile
from PIL import Image

import main


def image_upload():
    content = io.BytesIO()
    Image.new('RGB', (40, 30), (128, 64, 32)).save(content, format='PNG')
    content.seek(0)
    return UploadFile(file=content, filename='date.png')


class CaptureClassifier:
    def __init__(self, classes):
        self.classes = classes
        self.inputs = []

    def __call__(self, tensor):
        self.inputs.append(tensor.clone())
        return torch.zeros((1, self.classes))


class CaptureFruitSession:
    def __init__(self):
        self.inputs = []

    def run(self, output_names, inputs):
        self.inputs.append(inputs['input_0'].copy())
        scores = np.full((1, 9), 0.01, dtype=np.float32)
        scores[0, 0] = 0.92
        return [scores]


class CaptureGate:
    def __init__(self, accepted=True):
        self.accepted = accepted
        self.inputs = []

    def run(self, output_names, inputs):
        self.inputs.append(inputs['image'].copy())
        return [np.array([[0.0, 10.0] if self.accepted else [10.0, 0.0]], dtype=np.float32)]


class PreprocessingTests(unittest.TestCase):
    def test_default_preserves_existing_tensor(self):
        with patch.dict(os.environ, {'DATE_IMAGE_SIZE': '224', 'DATE_NORMALIZATION': 'imagenet'}):
            transform = main.build_date_inference_transform()
        image = Image.new('RGB', (40, 30), (128, 64, 32))
        torch.testing.assert_close(transform(image), main.INFERENCE_TRANSFORM(image))

    def test_invalid_config_fails_clearly(self):
        for size in ['zero', '0', '-1', '1025', '224.5']:
            with self.subTest(size=size), patch.dict(os.environ, {'DATE_IMAGE_SIZE': size}), self.assertRaisesRegex(ValueError, 'DATE_IMAGE_SIZE'):
                main.build_date_inference_transform()
        with patch.dict(os.environ, {'DATE_IMAGE_SIZE': '224', 'DATE_NORMALIZATION': 'unexpected'}), self.assertRaisesRegex(ValueError, 'DATE_NORMALIZATION'):
            main.build_date_inference_transform()


class ClassificationTimingTests(unittest.IsolatedAsyncioTestCase):
    async def test_custom_date_transform_keeps_gate_and_fruit_unchanged(self):
        classifier = CaptureClassifier(8)
        fruit = CaptureFruitSession()
        gate = CaptureGate()
        with patch.dict(os.environ, {'DATE_IMAGE_SIZE': '256', 'DATE_NORMALIZATION': 'none'}):
            custom = main.build_date_inference_transform()
        state = {'model': classifier, 'device': torch.device('cpu'), 'gate': {'type': 'onnx', 'model': gate, 'input_name': 'image'}, 't_gate': 0.4, 'fruit_model': {'session': fruit, 'input_name': 'input_0'}, 'fruit_gate': None}
        response = Response()
        with patch.dict(main.app_state, state, clear=True), patch.object(main, 'DATE_INFERENCE_TRANSFORM', custom):
            result = await main.classify(response=response, image=image_upload())
            await main.classify_fruits(image=image_upload())
        self.assertTrue(result['is_date'])
        self.assertEqual(tuple(classifier.inputs[0].shape), (1, 3, 256, 256))
        self.assertAlmostEqual(classifier.inputs[0][0, 0, 0, 0].item(), 128 / 255)
        expected = main.INFERENCE_TRANSFORM(Image.new('RGB', (40, 30), (128, 64, 32))).unsqueeze(0)
        torch.testing.assert_close(torch.from_numpy(gate.inputs[0]), expected)
        self.assertEqual(fruit.inputs[0].shape, (1, 224, 224, 3))
        np.testing.assert_allclose(fruit.inputs[0][0, 0, 0], [128, 64, 32])
        metrics = response.headers['Server-Timing'].split(', ')
        self.assertEqual([metric.split(';')[0] for metric in metrics], ['preprocess', 'gate', 'classify'])
        self.assertTrue(all(float(metric.split('=')[1]) >= 0 for metric in metrics))

    async def test_gate_rejection_skips_classifier_and_reports_zero(self):
        classifier = CaptureClassifier(8)
        gate = CaptureGate(accepted=False)
        response = Response()
        state = {'model': classifier, 'device': torch.device('cpu'), 'gate': {'type': 'onnx', 'model': gate, 'input_name': 'image'}, 't_gate': 0.4}
        with patch.dict(main.app_state, state, clear=True):
            result = await main.classify(response=response, image=image_upload())
        self.assertFalse(result['is_date'])
        self.assertEqual(classifier.inputs, [])
        self.assertIn('classify;dur=0.000', response.headers['Server-Timing'])

    async def test_missing_gate_reports_zero(self):
        response = Response()
        with patch.dict(main.app_state, {'model': CaptureClassifier(8), 'device': torch.device('cpu'), 'gate': None}, clear=True):
            await main.classify(response=response, image=image_upload())
        self.assertIn('gate;dur=0.000', response.headers['Server-Timing'])


if __name__ == '__main__':
    unittest.main()
