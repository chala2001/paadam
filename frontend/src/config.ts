export const APP_NAME = 'Paadam'

export const WHATSAPP_NUMBER = '94785104489'

export const whatsappLink = (message: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
