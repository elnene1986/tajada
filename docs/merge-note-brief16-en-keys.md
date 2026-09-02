# Merge note — English keys owed by brief 16

`main` has no `src/i18n/en.json`; that file arrives with the
`feat/language-toggle` branch (brief 10). The branch
`feat/deduction-correctness` added Spanish keys with no English
counterpart, so **whichever of the two merges second must add these**, or
they will silently fall back to Spanish in an English build.

`t()` returns the key itself when it is missing, so a gap shows up as raw
`category.meals` text on screen rather than a crash.

| key | es | suggested en |
|---|---|---|
| `category.utilities` | Servicios | Utilities |
| `category.utilities.schedC` | Línea 25 — Servicios | Line 25 — Utilities |
| `category.meals` | Comidas de Negocio | Business Meals |
| `category.meals.schedC` | Línea 24b — Comidas (50%) | Line 24b — Meals (50%) |
| `catTip.utilities` | Internet, teléfono y servicios que también usas para el negocio… | Internet, phone and utilities you also use for the business. Almost always mixed-use — tell me what share was work and I'll only count that. |
| `catTip.meals` | Comidas con clientes, colaboradores o del equipo en rodaje… | Meals with clients, collaborators or crew on a shoot. The IRS only allows 50% — I apply it for you. |
| `review.businessShare` | ¿Qué parte fue de trabajo? | How much of this was work? |
| `review.businessShareOut` | Deducible: {ded} de {amt} | Deductible: {ded} of {amt} |
| `review.bulkReady` | {count} gastos ya están claros | {count} expenses are already clear |
| `review.bulkHint` | Alta confianza, con su categoría sugerida. | High confidence, with a suggested category. |
| `review.bulkAcceptCta` | Confirmar | Confirm |
| `review.bulkDone` | {count} confirmados de una vez. | {count} confirmed at once. |
| `review.bulkUndo` | Deshacer | Undo |
| `summary.pdfBusinessShare` | de uso de negocio | business use |
| `summary.pdfStatutoryCap` | límite del 50% en comidas | 50% meals limit |
| `summary.reducedLabel` | Ajustado por uso mixto y límites | Adjusted for mixed use and limits |
| `summary.assetLabel` | Equipo (posible Sección 179) | Equipment (possible Section 179) |
| `summary.assetNote` | Es un activo, no un gasto corriente… | It's an asset, not a current expense. It only lowers this year's tax in full if your preparer elects Section 179; otherwise it's spread over several years. |

Also changed, and it is a **column addition, not a rename**:

`summary.csvHeader` gained three columns —
`Fecha,Descripción,Origen,Tipo,Monto,% Negocio,Deducible,Activo`.
Anything importing the old five-column shape keeps working.

## Placement conflict to expect

Both branches insert into `src/i18n/es.json`. The additions here sit next
to `summary.csvHeader`, `review.category` and the `category.*` block, so
git may flag adjacent-line conflicts. Resolve by keeping BOTH sides —
none of these keys collide by name.
