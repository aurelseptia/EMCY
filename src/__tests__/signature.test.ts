import { describe, it, expect } from 'vitest';
import { getSignatureImageSource } from '../lib/signature';

describe('getSignatureImageSource', () => {
  it('mengembalikan data URL gambar apa adanya', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';
    expect(getSignatureImageSource(dataUrl)).toBe(dataUrl);
  });

  it('mengonversi tautan Google Drive format /file/d/{id}/view', () => {
    const url = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing';
    expect(getSignatureImageSource(url)).toBe(
      'https://drive.google.com/uc?export=view&id=1AbCdEfGhIjKlMnOp'
    );
  });

  it('mengonversi tautan Google Drive format query ?id={id}', () => {
    const url = 'https://drive.google.com/open?id=XYZ_987654';
    expect(getSignatureImageSource(url)).toBe(
      'https://drive.google.com/uc?export=view&id=XYZ_987654'
    );
  });

  it('menolak URL yang bukan dari Google Drive atau bukan HTTPS', () => {
    expect(() => getSignatureImageSource('https://example.com/ttd.png')).toThrow(
      /Google Drive/i
    );
    expect(() =>
      getSignatureImageSource('http://drive.google.com/file/d/12345/view')
    ).toThrow(/Google Drive/i);
  });

  it('menolak URL tidak valid atau tanpa ID file', () => {
    expect(() => getSignatureImageSource('bukan-url')).toThrow(/valid/i);
    expect(() => getSignatureImageSource('https://drive.google.com/drive/my-drive')).toThrow(
      /ID file/i
    );
  });
});
