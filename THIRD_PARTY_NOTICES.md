# Third-party data, media and software

| Component | Where | Licence |
|---|---|---|
| Lexique 3 (B. New, C. Pallier, L. Ferrand and others, http://www.lexique.org) | `docs/words.csv`: pronunciation, frequency and gender, simplified and corrected; also the word checks | CC BY-SA 4.0 (`docs/words.csv` stays under CC BY-SA 4.0) |
| SCOWL (Kevin Atkinson, http://wordlist.aspell.net), through the npm package `wordlist-english` | `docs/english.txt`: common English words | SCOWL licence (free use with its copyright notice: Copyright 2000-2016 by Kevin Atkinson), package MIT |
| Lefff (B. Sagot, Inria), through `french-verbs-lefff` and `french-words-gender-lefff` (RosaeNLG) | conjugations in `data/verbs/lefff.json`, `data/verb-forms.json` and `docs/verbs.json`; missing genders | LGPL-LR (Lefff); Apache-2.0 (packages) |
| Transformers.js 4.3.2, `docs/vendor/transformers.min.js` | speech recognition | Apache-2.0, © Hugging Face (`docs/vendor/LICENSE-transformers.txt`) |
| Recordings in `speech/` | “Natural speech” | short excerpts of the CEFC (Orféo project, ORTOLANG, https://hdl.handle.net/11403/cefc-orfeo), volume evened out, CC BY-NC-SA 3.0 or 4.0: file, time and licence of each in `speech/voices.json` |
| ONNX Runtime Web, `docs/vendor/ort-*` | speech recognition | MIT, © Microsoft (`docs/vendor/LICENSE-onnxruntime.txt`) |
| Whisper Base (`onnx-community/whisper-base`, from OpenAI) | downloaded by the browser from Hugging Face on first use; not stored here | MIT |
| LFM2.5 1.2B Instruct (Liquid AI, `LiquidAI/LFM2.5-1.2B-Instruct-ONNX`) | free conversations; downloaded by the browser from Hugging Face if the learner asks for it; not stored here | LFM Open License v1.0 |
| Microsoft Fluent Emoji, `docs/pics/` | pictures to name | MIT, © Microsoft |
| game-icons.net silhouettes, `docs/pics/` | recoloured | CC BY 3.0, author shown under each picture |

Shown to users at run time, not stored here: Wiktionary and Wiktionnaire (CC BY-SA 4.0, linked under each entry), French Wikipedia (CC BY-SA 4.0), Tatoeba sentences (CC BY 2.0 FR) and recordings (licence and speaker shown; recordings without a licence are not used), Wikimedia Commons and Lingua Libre recordings and photos (author and licence linked).

`test/fixtures/` holds short excerpts adapted from Wiktionnaire and Wiktionary (CC BY-SA 4.0).
