# Word Vector Lab

A step-by-step lesson in how a language model compares two words. Live at [vectorlab.bitilia.com](https://vectorlab.bitilia.com).

![King and queen as arrows on a 3D grid, with the cosine similarity worked out](public/og-image.png)

Pick two words and they appear as arrows on a 3D grid. The lesson then works through the dot product, the length of each arrow, the cosine similarity and the angle between them, filling in every number as it goes.

## How the values were obtained

Each of the 24 words was run through [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) with [transformers.js](https://github.com/huggingface/transformers.js) (mean pooling, normalised), which gives 384 numbers per word.

To draw them, the vectors were centred on their average and reduced to 3 numbers with PCA, keeping the 3 directions in which these words differ most. The result was scaled so a typical arrow is 3 units long and rounded to 2 decimals. That was done once, and the output is [`src/vocab.json`](src/vocab.json). No model runs in the browser.

In the lesson, each value is rounded to 3 decimals before the next step uses it, as you would by hand, and the angle to 1 decimal.

Squeezing 384 numbers into 3 keeps the four groups apart but exaggerates the differences. Words in the same group look closer than the full model thinks, and words from different groups can look opposite:

| Pair | Full model (384 numbers) | Lesson (3 numbers) |
|---|---|---|
| king / queen | 0.681 | 0.994 |
| cat / dog | 0.661 | 0.984 |
| apple / banana | 0.424 | 0.850 |
| cat / truck | 0.448 | −0.376 |

The maths is the same either way; the full model just uses 384 numbers instead of 3. The similarity labels in the lesson describe the 3D picture, not the model's own verdict.

## Embedding

`/embed/` is a compact version for iframes. The main page has an "Embed this demo on your site" link with the code, or use:

```html
<iframe src="https://vectorlab.bitilia.com/embed/" title="Word Vector Lab" width="100%" height="640"
  style="border:0;border-radius:16px;max-width:1100px" loading="lazy"></iframe>
```

## Credits

- [es3d](https://es3d.org) for the 3D view
- [Fragment Mono](https://github.com/weiweihuanghuang/fragment-mono) ([SIL Open Font License](src/fonts/OFL.txt))
- Icons from [SVG Repo](https://www.svgrepo.com)
- Built with [Vite](https://vite.dev)

## Privacy

Everything runs in the browser. There are no accounts, cookies, analytics or trackers, and nothing you pick is sent or saved.

## AI use

AI was used alongside humans to create the code in this project.

## License

[Apache 2.0](LICENSE)
