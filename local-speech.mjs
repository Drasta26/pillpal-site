// Fail closed: never fall back to browser-provider speech processing.
export async function prepareLocalRecognition(SR, recognition) {
  if (!('processLocally' in recognition) || typeof SR.available !== 'function') {
    throw new Error('On-device speech unavailable');
  }
  const availability = await SR.available({langs:['en-GB'], processLocally:true});
  if (availability !== 'available') throw new Error('Local language pack unavailable');
  recognition.processLocally = true;
  if (recognition.processLocally !== true) throw new Error('Local processing not enabled');
  return recognition;
}
