export function OrderActionFeedback({
  feedback,
}: {
  feedback: { type: 'error' | 'info'; text: string } | null;
}) {
  if (!feedback) return null;

  return (
    <div
      role={feedback.type === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-2.5 text-xs ${
        feedback.type === 'error'
          ? 'border-[#dc2626]/50 bg-[#dc2626]/10 text-red-200'
          : 'border-sky-500/40 bg-sky-500/10 text-sky-200'
      }`}
    >
      {feedback.text}
    </div>
  );
}
