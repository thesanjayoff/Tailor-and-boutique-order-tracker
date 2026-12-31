/**
 * Privacy guard for photos: warns staff if a human face may be present so the shop
 * keeps only garment, cloth, and design photos (no customer faces/bodies).
 * Uses the native browser FaceDetector API when available, plus a gentle reminder heuristic.
 */

export interface FaceCheckResult {
  possibleFaceDetected: boolean;
  method: 'native_face_detector' | 'policy_reminder';
  messageEn: string;
  messageTa: string;
}

export async function checkImageForFaces(dataUrl: string): Promise<FaceCheckResult> {
  const defaultOk: FaceCheckResult = {
    possibleFaceDetected: false,
    method: 'policy_reminder',
    messageEn: 'Reminder: Save garment, cloth, and design photos only — no customer faces or bodies.',
    messageTa: 'நினைவூட்டல்: உடை, துணி, டிசைன் படங்கள் மட்டுமே சேமிக்கவும் — வாடிக்கையாளர் முகம் அல்லது உடல் படங்கள் வேண்டாம்.',
  };

  try {
    const Detector = (globalThis as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect(img: HTMLImageElement): Promise<Array<unknown>>;
      };
    }).FaceDetector;

    if (!Detector) return defaultOk;

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });
    const detector = new Detector({ fastMode: true, maxDetectedFaces: 3 });
    const faces = await detector.detect(img);
    if (faces.length > 0) {
      return {
        possibleFaceDetected: true,
        method: 'native_face_detector',
        messageEn: `Possible face detected (${faces.length}). Please photograph only the garment, cloth, or design.`,
        messageTa: `முகம் காணப்படுவதாகத் தெரிகிறது (${faces.length}). உடை, துணி அல்லது டிசைனை மட்டுமே படம் எடுக்கவும்.`,
      };
    }
    return {
      ...defaultOk,
      method: 'native_face_detector',
    };
  } catch {
    return defaultOk;
  }
}
