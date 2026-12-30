# Viewfinder: alt text for photos

A web app for writing, checking, approving and delivering alt text, plus the image captioning research project (VGG16 features and an LSTM trained on Flickr8k) it grew from.

Live: https://viewfinder-captions.vercel.app

![Landing page](docs/img/home.jpg)

## What it does

| Area | What you can do |
|---|---|
| Add photos | Drop, choose or paste up to 100 photos. An open model in the browser drafts captions one by one; pause, resume or skip. The queue survives a reload. Duplicates, non-images and files over 25 MB are reported and skipped. Alt text already stored inside a JPEG or PNG is read and kept. |
| Checks | Missing text, file names and placeholders, "image of" openings, length, repeated words, capitals, control names on link images, decorative images with text, house style. Most findings have a one-click fix. |
| Review | Set each image's purpose (informative, link or button, chart or diagram, decorative), add a long description, tags and notes, and move it from draft to approved. Images with errors cannot be approved; editing an approved one returns it to draft. |
| Library | Search, filter by project and status, and select many to approve, send to review, fix, tag, move, export or delete. |
| House style | Per project: maximum length, preferred terms, words to avoid, full-stop rule. |
| Page audit | Paste or open HTML, see every `img`, image input and area with its problems, fill from your library by file name, and take the fixed markup back. Nothing in the pasted page is run or fetched. |
| Export | ZIP of photos with the IPTC *Alt Text (Accessibility)* field written into each JPEG and PNG, plus CSV, JSON, HTML, Markdown and a quality report. Full backup and restore. |
| The model | Recorded captions from the project's own model, a BLEU lab, a 3D VGG16 explorer and the training record. |

![Library](docs/img/library.jpg)
![Editor](docs/img/editor.jpg)

Full description: [docs/Viewfinder-Documentation.pdf](docs/Viewfinder-Documentation.pdf).

## Run locally

Static files with no build step, no server code and no keys.

```
python -m http.server -d web 8000
```

Open http://localhost:8000. Opening the files directly from disk does not work, because the app uses JavaScript modules.

## Configuration

None. There are no environment variables and no database to set up.

At run time the browser loads, from public CDNs: fonts (Google Fonts), three.js 0.170.0 and, on the first caption only, Transformers.js 3.7.5 with the `Xenova/vit-gpt2-image-captioning` model (about 250 MB, then cached).

## Tests

```
npm test
```

Needs Node 22 or newer and installs nothing. Covers the alt text checks, reading and writing image metadata, the ZIP writer and reader, export escaping and BLEU.

## Deployment

A static deployment of the `web` folder (`vercel.json` sets `outputDirectory`).

## Limits

- Everything is stored in one browser (IndexedDB). There are no accounts and no sync; use a backup to move or protect your work.
- Captions are drafts from a small general model. It often gets people, animals and text wrong. A person must check each one.
- The captioning model is not the one trained in this project; that model's weights are not in the repository.
- The model writes English only.
- Metadata is written into JPEG and PNG only. Other formats are exported unchanged, with their text in the CSV. Some sites and tools strip metadata, or do not read this field.
- The checks are rules of thumb. Passing them does not make a page conform to WCAG.

## Notebook

`Visual-Description-Generator-for-Images.ipynb` needs TensorFlow, the Flickr8k images and `captions.txt`, and the VGG16 weights. Point `DATA_DIR` and `VGG16_WEIGHTS` at them.
After training it saves `caption_model.keras`, `tokenizer.json` and `config.json` to `OUTPUT_DIR` (default `model_out`). The
weights from the original run were not kept, so these files are not in the repository until the notebook is run again.

```
pip install -r requirements.txt
```

The corrected code has been syntax-checked and its split and batching functions exercised on stand-in data. It has not been retrained since the corrections, so no new scores are claimed.

### Corrections made to the original notebook

- Image features were the 1000 ImageNet probabilities instead of the 4096 `fc2` values.
- The training cell used random noise and random word ids.
- The split was by caption and did not separate train, validation and test.
- The vocabulary included test captions.
- The previously reported BLEU of 0.875 was a hard-coded leftover value and is withdrawn.

## Credits

Shahzeb Faisal and Haris Amjad. Example photos come from the Flickr8k research dataset.
