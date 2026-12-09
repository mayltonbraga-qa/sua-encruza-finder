/**
 * Lets a long e-mail break at "@" and "." first (invisible break points), instead of in the
 * middle of a word: "maria.silva@" / "mailinator.com" rather than "...mailinator.co" / "m".
 */
export function softWrapEmail(email: string): string {
  return email.replace(/([@._-])/g, "$1\u200b");
}
