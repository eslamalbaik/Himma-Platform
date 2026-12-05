// AI-W-06, the audio version of an article: the browser reads the text aloud (Web Speech API) in the text's
// language. Nothing is sent to the server.

// ** React Imports
import { useEffect, useState } from 'react'

// ** MUI Imports
import Button from '@mui/material/Button'

// ** Third Party Imports
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

// ** Icon Imports
import Icon from 'src/@core/components/icon'

const ListenButton = ({ text, language, ...props }) => {
  const { t } = useTranslation()
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => () => window.speechSynthesis?.cancel(), [])

  const toggle = () => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null
    if (!synth) {
      toast.error(t('ai.listenUnsupported'))

      return
    }
    if (speaking) {
      synth.cancel()
      setSpeaking(false)

      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language === 'en' ? 'en-US' : 'ar-SA'
    const voice = synth.getVoices().find(v => v.lang?.toLowerCase().startsWith(language === 'en' ? 'en' : 'ar'))
    if (voice) utterance.voice = voice
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    synth.cancel()
    synth.speak(utterance)
    setSpeaking(true)
  }

  return (
    <Button
      variant='outlined'
      onClick={toggle}
      disabled={!text?.trim()}
      startIcon={<Icon icon={speaking ? 'tabler:player-stop' : 'tabler:volume'} />}
      {...props}
    >
      {t(speaking ? 'ai.stopListening' : 'ai.listen')}
    </Button>
  )
}

export default ListenButton
