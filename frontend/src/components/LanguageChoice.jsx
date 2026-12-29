import { LANGUAGES, changeLanguage, language } from '../i18n'
import Dropdown from './Dropdown'

/** The language of the site. The page is loaded again in the new one; `onLeave` is called before that. With `inWords` the button says that it is the language. */
export default function LanguageChoice({ onLeave, inWords }) {
  function choose(code) {
    onLeave?.()
    changeLanguage(code)
  }

  return (
    <Dropdown id="language-choice" text={inWords ? 'Language' : LANGUAGES.find(({ code }) => code === language).short} buttonLabel="Language" panelLabel="Language" panelClass="w-max" atRight>
      {close => LANGUAGES.map(({ code, name }) => (
        <button key={code} type="button" lang={code} aria-pressed={code === language} onClick={() => code === language ? close() : choose(code)}
          className={'block w-full py-1.5 text-start text-[12px] ' + (code === language ? 'text-white' : 'text-slate-400 hover:text-slate-100')}>
          {name}
        </button>
      ))}
    </Dropdown>
  )
}
