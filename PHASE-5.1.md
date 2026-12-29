# Multi-file analysis and follow-ups

Open the website and attach both files from tests/fixtures, Orders51.csv and Customers51.csv. Leave both files attached throughout the example. Enable **Remember last 3 turns in memory** in Settings.

## Guided analysis without a model

Select Analyze and leave custom generation unchecked. Ask “Total Sales by Region” and then “Top 1” in the same message box. Expect North 150 and South 110, then North 150. Try “Average instead” to rank by average sales.

The guided lookup matches a measure in one sheet with a grouping column from another. It requires one unambiguous lookup key, unique on the grouping side and present for every source row. Matching ignores punctuation and case in column names. Key values must match after cleaning. The relationship scan is bounded and looks at nonnumeric fields, including common identifier columns. It may miss numeric identifiers or fields with different names. Expand **Possible file matches** to review overlapping keys and unmatched rows. Repeated keys on both sides can inflate totals. Review the intended relationship before using model-generated joins.

## Custom analysis with a local coding model

Choose a local model, enable Summary context, attach the files and select Analyze. Pick SQL or Python and enable custom generation. Try this question.

> Join orders to customers by CustomerID. First sum Sales by Region, then return the difference between highest and lowest regional totals as one number.

Expected difference is 40. Ask “Double that difference. Return one number.” Expect 80. Use the message box directly. Closing or editing the analysis clears context.

The model can propose up to five steps. Each step must pass the result comparison before the next starts. Intermediate and prior results stay in the local worker during execution. The model receives schema, possible matches, question history and prior output column labels. SQL can read s0, s1, etc. Python can use steps[0], steps[1], etc. The last successful result is available as prev. For large datasets aggregate before returning results. Each step has a 100-row output limit. The model can retry up to twice per failed step. Matching calculations do not guarantee a correct interpretation. If the model repeats an eligible numeric SQL query, Siftella checks an alternative arithmetic expression using the same rows and logs that substitution. Inspect the join and filters in Code.

Memory is session-only. Changing files, cleaning options, model or privacy context clears it. Turn memory off to make requests independent. Local AI can be slow and results vary by model.
