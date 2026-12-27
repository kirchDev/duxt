/**
 * The released editions `DUXT_DOCS_RELEASES=few` keeps beside `latest`, for a
 * pull request into `dev`. A release never changes, yet every one of them is
 * parsed, indexed and dumped again by each build, in five languages.
 *
 * One recent edition and one from before the monorepo, because a check needs a
 * deprecated version, another page tree and both spellings of a tag. Their
 * English and German collections exercise translations and locale fallback.
 * A pull request into `main` and every deploy build all editions and locales.
 */
export const FEW_RELEASES = ['duxt@v0.15.0', 'v0.5.0'];
