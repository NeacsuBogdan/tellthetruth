const REPEATED_CHARACTER_STREAK = /(.)\1{6,}/u;
const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export interface ReviewCommentValidationResult {
  errors: string[];
  normalizedComment: string;
  wordCount: number;
  isValid: boolean;
}

const addError = (errors: string[], message: string): void => {
  if (!errors.includes(message)) {
    errors.push(message);
  }
};

const hasRepeatedWordStreak = (words: string[]): boolean => {
  let streak = 1;

  for (let index = 1; index < words.length; index += 1) {
    if (words[index] === words[index - 1]) {
      streak += 1;
      if (streak >= 4) {
        return true;
      }
      continue;
    }

    streak = 1;
  }

  return false;
};

const hasDominantWordSpam = (words: string[]): boolean => {
  const counts = new Map<string, number>();

  for (const word of words) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }

  const maxCount = Math.max(...counts.values());
  const threshold = Math.max(6, Math.floor(words.length * 0.5));

  return maxCount >= threshold;
};

export const validateReviewComment = (comment: string): ReviewCommentValidationResult => {
  const normalizedComment = comment.replace(/\s+/g, ' ').trim();
  const words = Array.from(normalizedComment.matchAll(WORD_PATTERN), (match) =>
    match[0].toLowerCase(),
  );

  const errors: string[] = [];

  if (normalizedComment.length < 80) {
    addError(errors, 'Comment must be at least 80 characters long.');
  }

  if (normalizedComment.length > 800) {
    addError(errors, 'Comment must be at most 800 characters long.');
  }

  if (words.length < 12) {
    addError(errors, 'Comment must include at least 12 words.');
  }

  if (!/[\p{L}\p{N}]/u.test(normalizedComment)) {
    addError(errors, 'Comment must include readable text, not only emojis or punctuation.');
  }

  const strippedWhitespace = normalizedComment.replace(/\s/g, '');
  if (REPEATED_CHARACTER_STREAK.test(strippedWhitespace)) {
    addError(errors, 'Comment has too many repeated characters in sequence.');
  }

  if (words.length > 0 && (hasRepeatedWordStreak(words) || hasDominantWordSpam(words))) {
    addError(errors, 'Comment is too repetitive. Add more specific details.');
  }

  return {
    errors,
    normalizedComment,
    wordCount: words.length,
    isValid: errors.length === 0,
  };
};
