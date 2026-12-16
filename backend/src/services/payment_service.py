class PaymentService:
    _attempt_count = 0

    def authorize(self, amount: float, payment_summary: str) -> tuple[bool, str]:
        if amount <= 0:
            return False, "Invalid order total."
        if not payment_summary or not payment_summary.strip():
            return False, "Payment method is required."

        PaymentService._attempt_count += 1
        # Deny every 3rd payment request to simulate authorization failure
        if PaymentService._attempt_count % 3 == 0:
            return False, "Credit Card Authorization Failed."

        return True, "Approved"