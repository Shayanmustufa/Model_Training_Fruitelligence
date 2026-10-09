import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import main

class DateCheckpointTests(unittest.TestCase):
    def test_local_checkpoint_is_mobilevit(self):
        self.assertEqual(main._local_checkpoint_path(), Path(main.__file__).parent.parent / 'Classifier' / main.DATE_CHECKPOINT_FILENAME)

    def test_explicit_override_precedence_and_missing_file(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint = Path(directory) / 'override.pth'
            checkpoint.touch()
            with patch.dict(os.environ, {'MODEL_PATH': str(checkpoint)}):
                self.assertEqual(main.resolve_checkpoint(), checkpoint)
            with patch.dict(os.environ, {'MODEL_PATH': str(checkpoint.with_name('missing.pth'))}):
                with self.assertRaises(FileNotFoundError):
                    main.resolve_checkpoint()

    def test_cloud_cache_does_not_reuse_resnet_checkpoint(self):
        with tempfile.TemporaryDirectory() as directory:
            (Path(directory) / 'resnet50_fold2_finetuned_best.pth').touch()
            expected = Path(directory) / main.DATE_CHECKPOINT_FILENAME
            with patch.dict(os.environ, {'MODEL_PATH': '', 'GDRIVE_MODEL_ID': 'mobilevit-id', 'MODEL_CACHE_DIR': directory}), patch.object(main, '_local_checkpoint_path', return_value=None), patch.object(main, '_download_from_gdrive', return_value=expected) as download:
                self.assertEqual(main.resolve_checkpoint(), expected)
                download.assert_called_once_with('mobilevit-id', expected)

    def test_wrong_architecture_or_label_order_is_rejected(self):
        valid = {'model_state_dict': {}, 'timm_model_name': 'mobilevit_s', 'architecture': 'mobilevit_s', 'class_names': main.CLASS_NAMES.copy()}
        self.assertEqual(main._validate_date_checkpoint(valid), {})
        for field, value in [('timm_model_name', 'resnet50'), ('architecture', 'resnet50'), ('class_names', list(reversed(main.CLASS_NAMES))), ('model_state_dict', None)]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                main._validate_date_checkpoint({**valid, field: value})

if __name__ == '__main__':
    unittest.main()
