# Catalog photos: sources, permissions and how to add them

Every figure keeps its permanent id (like `b12`, `csm3` or `tdf034`). Photos are linked to that id in
`data/figure-image-manifest.json`, and the site only reads `js/catalog-images.js`, which is generated from it.

## The rule

A photo appears on the site only when **both** are true:

1. Its permission is `own-photo`, `granted`, `cc0` or `cc-by`.
2. You have checked it shows the exact release (not a reissue, recolor or look-alike) and marked it **verified**.

Being publicly visible on a website does not make a photo free to reuse. Product photos on Tamashii Web,
Bandai, dragonballactionfigures.com and third-party maker sites belong to their owners. Without written
permission, record them as `pending` (or don't import them at all), and they are never shown.

| Permission | Meaning | Shown? |
|---|---|---|
| `own-photo` | You took it | Yes, once verified |
| `granted` | Written permission from the rights holder. Put how and when in `--note` | Yes, once verified |
| `cc0` | Public domain dedication | Yes, once verified |
| `cc-by` | Creative Commons Attribution. Credit goes in `--credit` | Yes, with credit |
| `pending` | Asked, no answer yet | No |
| `denied` | Refused | No |

Personal photos users upload in the app are separate. They live in each user's own storage folder and never
become catalog photos.

## One-time setup on your Mac

```bash
cd ~/capsule-vault/scripts      # wherever you cloned the repo
npm install                     # installs the image library (sharp)
```

## Fastest path: your own photos

1. Take one photo per figure on a plain background. Front view, whole figure in frame.
2. Name each file with the figure's id. In the app, open the figure: the id is in its share link
   (`#fig-b12`). Add `-box` for the box photo and `-2`, `-3` for extra angles:
   `b12.jpg`, `b12-box.jpg`, `b12-2.jpg`.
3. Put them in one folder and run:

```bash
node import-catalog-images.mjs batch --dir ~/Desktop/vault-photos --permission own-photo --credit "Capsule Vault" --verified
node validate-catalog-images.mjs
cd .. && git add assets data js/catalog-images.js docs && git commit -m "Add figure photos" && git push
```

Files that aren't named by id go to the review queue with their best name matches:

```bash
node import-catalog-images.mjs queue
node import-catalog-images.mjs approve --n 0 --id b9 --verified
```

If a batch stops halfway, run the same command again. Finished files are skipped.

## Photos with permission from a maker

```bash
node import-catalog-images.mjs url --id tdf034 --url https://maker.example/img.jpg --permission granted \
  --credit "Demoniacal Fit" --source https://maker.example/product --note "Email from maker, 2026-12-01"
```

`page` lists the images on a product page you have permission for and queues them for review:

```bash
node import-catalog-images.mjs page --url https://maker.example/product --permission granted --credit "Maker" --note "..."
```

## Other commands

```bash
node import-catalog-images.mjs verify --id b12          # mark photos as checked
node import-catalog-images.mjs meta --id b12 --jan 4573102xxxxxx --edition "Reissue"   # barcode and release details
node import-catalog-images.mjs remove --id b12 --kind gallery
node import-catalog-images.mjs report                   # coverage numbers
node validate-catalog-images.mjs [--online]             # broken files, duplicates, permission problems; writes docs/image-coverage.md
```

Replacing a figure's main photo: run `add` again with `--kind primary`. The old files are removed and the id stays the same.
