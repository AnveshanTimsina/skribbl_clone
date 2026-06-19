import {
  RegExpMatcher,
  TextCensor,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

const censor_ = new TextCensor();

export function isProfane(text: string): boolean {
  return matcher.hasMatch(text);
}

// Names and word lists are rejected outright; chat is censored so play isn't
// interrupted. Returns the text unchanged when clean.
export function censor(text: string): string {
  const matches = matcher.getAllMatches(text);
  return matches.length ? censor_.applyTo(text, matches) : text;
}
