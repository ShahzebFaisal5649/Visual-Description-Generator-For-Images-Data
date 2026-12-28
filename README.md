# Visual description generator for images

Image captioning with VGG16 features and an LSTM, trained on Flickr8k, plus a web app for writing alt text and inspecting the model.

## Web app

```
python -m http.server -d web 8000
```

Static files, no build step, no keys.

- Alt text writer: captions your own photo in the browser with the open `Xenova/vit-gpt2-image-captioning` model (about 250 MB on first use), with an editable library and CSV export. This is a pretrained model, not the one trained here.
- Recorded captions from the project's own model, with BLEU recomputed.
- BLEU lab, 3D VGG16 explorer and the training record.

## Notebook

`Visual-Description-Generator-for-Images.ipynb` needs TensorFlow, the Flickr8k images and `captions.txt`, and the VGG16 weights. Point `DATA_DIR` and `VGG16_WEIGHTS` at them.

```
pip install -r requirements.txt
```

The corrected code has been syntax-checked and its split and batching functions exercised on stand-in data. It has not been retrained since the corrections, so no new scores are claimed.

## Corrections

- Image features were the 1000 ImageNet probabilities instead of the 4096 `fc2` values.
- The training cell used random noise and random word ids.
- The split was by caption and did not separate train, validation and test.
- The vocabulary included test captions.
- The previously reported BLEU of 0.875 was a hard-coded leftover value and is withdrawn.

## Credits

Shahzeb Faisal and Haris Amjad. Example photos come from the Flickr8k research dataset.
