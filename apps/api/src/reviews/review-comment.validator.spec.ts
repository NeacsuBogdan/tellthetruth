import { validateReviewComment } from './review-comment.validator';

describe('validateReviewComment', () => {
  it('accepts a detailed, natural comment', () => {
    const result = validateReviewComment(
      'Loved the calm atmosphere, helpful staff, and clean tables. Coffee arrived quickly and tasted balanced, while the pastry selection stayed fresh throughout our long morning visit.',
    );

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.wordCount).toBeGreaterThanOrEqual(12);
  });

  it('rejects comments shorter than 80 chars', () => {
    const result = validateReviewComment('Service was nice and quick, but I expected more variety on the menu.');

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('Comment must be at least 80 characters long.');
  });

  it('rejects comments with too few words', () => {
    const result = validateReviewComment(
      'Outstanding team, spotless seating, flavorful pastries, dependable wifi, relaxed ambiance, layout.',
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('Comment must include at least 12 words.');
  });

  it('rejects emoji or punctuation only content', () => {
    const result = validateReviewComment(
      '!!! ??? :) :) :) !!! ??? :) :) :) !!! ??? :) :) :) !!! ??? :) :) :) !!! ???',
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain(
      'Comment must include readable text, not only emojis or punctuation.',
    );
  });

  it('rejects repeated character streak spam', () => {
    const result = validateReviewComment(
      'This place is soooooooo amazing and we had incredible service from the team all evening while the food stayed hot and consistent from start to finish.',
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('Comment has too many repeated characters in sequence.');
  });

  it('rejects repeated word spam', () => {
    const result = validateReviewComment(
      'Good good good good good good good good good good good good good good good good and still not enough unique detail to be useful to readers.',
    );

    expect(result.isValid).toBe(false);
    expect(result.errors).toContain('Comment is too repetitive. Add more specific details.');
  });
});
