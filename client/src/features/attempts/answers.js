/** Whether a saved or reviewed answer counts as answered. A cleared text field doesn't (P-32). */
export const isAnswered = (answer) => Boolean(answer?.selectedOptionId || answer?.text?.trim());
