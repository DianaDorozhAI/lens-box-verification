# Contact lens kit verification

[Open the browser MVP](https://dianadorozhai.github.io/lens-box-verification/)

A brand specialist photographs a standardized box of contact lens cartons. The check compares visible barcodes against the reference layout, flags discrepancies, and returns the expected barcode for an empty slot.

1. Open a sample, upload a top-down photo, or use the camera. The MVP expects a fixed six-slot layout.
2. Set the expected codes in row order and run the check.
3. Review the marked slots and their expected codes.

ZXing reads visible barcodes. If a code cannot be read, a MobileNetV2 model with a trained occupancy head distinguishes an empty slot from a carton with an unreadable label. ONNX Runtime executes the model locally in the browser. The expected code for an empty slot comes from the reference layout.

## Evaluation

| Check | Result |
| --- | --- |
| Occupancy on selected crops from two held-out client photos | 24/24 slots, including 5/5 empty slots |
| End-to-end verification on independently generated synthetic scenes | 12/12 scenes and 72/72 slots |

The occupancy head was trained on 120 synthetic crops and 36 labelled crops from two other client photos. The end-to-end scenarios cover a complete box, a missing carton, an unexpected barcode and an obscured label. See the [evaluation report](evaluation.json) and the [synthetic test images](synthetic-tests/). The repository includes synthetic fixtures only. The client-photo evaluation covers occupancy on selected slot crops.

For local use, serve this directory with `python -m http.server 8000` and open `http://localhost:8000`. See [model and asset credits](credits.txt) for third-party licenses.

## По-русски

[Открыть MVP в браузере](https://dianadorozhai.github.io/lens-box-verification/)

Приложение принимает кадр бокса с контактными линзами, считывает видимые штрихкоды и сверяет содержимое ячеек с эталоном. Для пустой ячейки показывает ожидаемый штрихкод. Снимок обрабатывается в браузере.

На двух отдельных фото клиента модель правильно определила наличие коробочек в 24 из 24 выбранных ячеек, включая все пять пустых. Сквозная проверка отработала на 12 из 12 синтетических сцен. Код, модель и [протокол проверки](evaluation.json) доступны в этом репозитории.
