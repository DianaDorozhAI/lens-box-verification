# Contact lens kit verification

[Open the browser MVP](https://dianadorozhai.github.io/lens-box-verification/)

A brand specialist photographs a standardized box of contact lens cartons. The app compares visible barcodes against a reference layout and triages the slots that need a manual check. The original client brief dates to December 2024. The browser MVP was developed and published in December 2026.

1. Open a sample, upload a top-down photo, or use the camera. The MVP expects a fixed six-slot layout.
2. Set the expected codes in row order and run the check.
3. Review the marked slots. Confirm or correct the occupancy estimate when needed. A manual confirmation applies to the current run.

ZXing reads visible barcodes. If a code cannot be read, a MobileNetV2 model with a trained occupancy head estimates whether the slot is empty. ONNX Runtime executes it locally in the browser. A probable empty slot shows the expected barcode from the reference. Intermediate scores prompt a manual check. The score bands are prototype rules, without calibrated probability estimates. The app asks for a retake or manual verification if it cannot match at least one reference barcode in each row. Uploaded images and manual decisions stay in the current browser session.

## Evaluation

| Check | Result |
| --- | --- |
| Occupancy on selected crops from two held-out client photos | 24/24 slots, including 5/5 empty slots |
| End-to-end verification on independently generated synthetic scenes | 12/12 scenes and 72/72 slots |
| Layout guard on incompatible frames | 5/5 frames routed to retake or manual check |

The occupancy head was trained on 120 synthetic crops and 36 labelled crops from two other client photos. The end-to-end scenarios cover a complete box, a missing carton, an unexpected barcode and an obscured label. See the [evaluation report](evaluation.json) and the [synthetic test images](synthetic-tests/). The repository includes synthetic fixtures only. The client-photo evaluation covers occupancy on selected slot crops.

For local use, run `python serve.py` and open `http://127.0.0.1:3117`. See [model and asset credits](credits.txt) for third-party licenses.

## По-русски

[Открыть MVP в браузере](https://dianadorozhai.github.io/lens-box-verification/)

Приложение принимает снимок бокса с контактными линзами, считывает видимые штрихкоды и сверяет их с эталоном. Если ячейка выглядит пустой, показывает ожидаемый штрихкод и просит сотрудника подтвердить наличие или отсутствие упаковки. Если раскладку проверить не удалось, предлагает переснять бокс или сверить его вручную. Снимок и решение сотрудника остаются в браузере в пределах текущей проверки.

На двух отдельных фото клиента модель правильно определила занятость 24 из 24 выбранных ячеек, включая все пять пустых. Сквозной тест прошли 12 из 12 синтетических сцен. На пяти несовместимых кадрах MVP предложил пересъёмку или ручную сверку. Исходная задача клиента относится к декабрю 2024 года. Браузерный MVP собран в декабре 2026 года. [Протокол проверки](evaluation.json)
