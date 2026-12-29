import json
import subprocess
import sys
import unittest
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]


class AnalysisOutputTests(unittest.TestCase):
    def test_analysis_outputs(self):
        subprocess.run(
            [sys.executable, "analytics/process_finances.py"],
            cwd=ROOT,
            check=True,
        )

        processed = ROOT / "data" / "processed"
        monthly = pd.read_csv(processed / "monthly_summary.csv")
        categories = pd.read_csv(processed / "category_summary.csv")
        kpis = json.loads((processed / "kpi_summary.json").read_text())

        self.assertEqual(len(monthly), 12)
        self.assertGreater(kpis["net_cash_flow"], 0)
        self.assertEqual(kpis["latest_month_income"], 8420)
        self.assertEqual(kpis["top_expense_category"], "Housing")
        self.assertGreater(categories["total_spend"].sum(), 0)


if __name__ == "__main__":
    unittest.main()
