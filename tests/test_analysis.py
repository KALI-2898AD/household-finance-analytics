import unittest

import pandas as pd

from analytics.process_finances import analyze


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.data = {
            "summary": pd.DataFrame([{
                "report_month": "2099-01",
                "currency": "INR",
                "total_transactions": "4",
                "incoming_amount": "120.00",
                "incoming_count": "1",
                "outgoing_amount": "80.00",
                "outgoing_count": "3",
                "net_cash_flow": "40.00",
                "source": "synthetic test fixture",
            }]),
            "categories": pd.DataFrame([
                {"category": "Transfers", "amount": "50.00", "transaction_count": "2"},
                {"category": "Food", "amount": "20.00", "transaction_count": "1"},
            ]),
            "outgoing": pd.DataFrame([
                {"recipient": "Example recipient", "amount": "50.00", "transaction_count": "", "details_status": "count not specified"},
            ]),
            "incoming": pd.DataFrame([
                {"sender": "Example sender", "amount": "90.00", "transaction_count": "1", "details_status": "partial"},
            ]),
            "merchants": pd.DataFrame([
                {"merchant": "Example shop", "category": "Food", "amount": "12.00", "amount_status": "reported", "notes": ""},
                {"merchant": "Unknown amount shop", "category": "Food", "amount": "", "amount_status": "not supplied", "notes": ""},
            ]),
        }

    def test_analysis_preserves_gaps_and_missing_values(self):
        dashboard, categories, merchants = analyze(self.data)

        self.assertEqual(dashboard["summary"]["category_amount_gap"], 10.0)
        self.assertEqual(dashboard["summary"]["unmapped_outgoing_count"], 0)
        self.assertEqual(dashboard["summary"]["identified_incoming_amount"], 90.0)
        self.assertIsNone(dashboard["outgoing"][0]["transaction_count"])
        self.assertIsNone(dashboard["merchants"][1]["amount"])
        self.assertEqual(dashboard["summary"]["highest_expense_category"], "Transfers")
        self.assertEqual(len(categories), 2)
        self.assertEqual(merchants["amount"].isna().sum(), 1)

    def test_top_level_incoming_outgoing_counts_are_validated(self):
        self.data["summary"].loc[0, "total_transactions"] = "5"
        with self.assertRaisesRegex(ValueError, "do not add up"):
            analyze(self.data)

    def test_multiple_real_monthly_summaries_are_available_for_trends(self):
        second_month = self.data["summary"].iloc[0].copy()
        second_month["report_month"] = "2099-02"
        second_month["incoming_amount"] = "130.00"
        second_month["outgoing_amount"] = "60.00"
        second_month["net_cash_flow"] = "70.00"
        self.data["summary"] = pd.concat(
            [self.data["summary"], pd.DataFrame([second_month])],
            ignore_index=True,
        )

        dashboard, _, _ = analyze(self.data)

        self.assertEqual(dashboard["summary"]["report_month"], "2099-02")
        self.assertEqual(len(dashboard["summary"]["summaries"]), 2)
        self.assertEqual(dashboard["summary"]["summaries"][0]["net_cash_flow"], 40.0)
        self.assertEqual(dashboard["summary"]["summaries"][1]["net_cash_flow"], 70.0)


if __name__ == "__main__":
    unittest.main()
