const link = (href: string, label: string) => (
  <a href={href} target="_blank" rel="noreferrer">
    {label}
  </a>
);

/** The licenses of the shared content ask for these credits. */
export function Credits() {
  return (
    <details>
      <summary>Content credits</summary>
      <ul>
        <li>
          Words and meanings are adapted from{' '}
          {link(
            'https://www.mdbg.net/chinese/dictionary?page=cc-cedict',
            'CC-CEDICT',
          )}
          , under{' '}
          {link(
            'https://creativecommons.org/licenses/by-sa/4.0/',
            'CC BY-SA 4.0',
          )}
          . Our adapted entries use the same license.
        </li>
        <li>
          Many practice sentences come from{' '}
          {link('https://tatoeba.org/', 'Tatoeba')} contributors, under{' '}
          {link(
            'https://creativecommons.org/licenses/by/2.0/fr/',
            'CC BY 2.0 France',
          )}
          .
        </li>
        <li>
          Recordings by Wei Gao and Nicolas Vion are from Shtooka (2006), under{' '}
          {link(
            'https://creativecommons.org/licenses/by/2.0/fr/',
            'CC BY 2.0 France',
          )}
          . We converted them, adjusted their volume and reduced noise.
        </li>
        <li>
          Other recordings are from{' '}
          {link('https://github.com/hugolpz/audio-cmn', 'Audio-CMN')} by Chen
          Wang, Yue Tan, Nicolas Vion and Hugo Pierre Lopez (2015), under{' '}
          {link(
            'https://creativecommons.org/licenses/by-sa/4.0/',
            'CC BY-SA 4.0',
          )}
          .
        </li>
      </ul>
    </details>
  );
}
