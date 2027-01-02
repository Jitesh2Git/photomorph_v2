// For the browser too, unlike lib/credits.ts.
export const creditsText = (credits: number) =>
  credits === 1 ? "1 credit" : `${credits.toLocaleString("en")} credits`;
