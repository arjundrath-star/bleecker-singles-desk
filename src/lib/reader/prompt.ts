export const buildPrompt = (absPath: string) =>
  `Read the image at ${absPath}. It is a photo of a Pokemon trading card, either raw or in a grading slab. ` +
  `If there is a grading label (PSA, BGS or CGC), read the card name, number, grade and certification number from the label exactly as printed. ` +
  `Otherwise read them from the card itself. Return only a JSON object with keys name, set_name, number, language (EN or JP), grader, grade, cert_number, confidence (a number from 0 to 1). ` +
  `Use null for anything not present. Never guess a cert number.`;

export const RETRY_SUFFIX = " Return only the JSON object.";
