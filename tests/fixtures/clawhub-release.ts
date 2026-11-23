import { hash } from 'node:crypto';

export const clawHubRelease = {
  owner: 'fixture-team',
  slug: 'review-kit',
  version: '1.2.3',
};

export const clawHubFiles = {
  'SKILL.md':
    '---\nname: review-kit\ndescription: Проверяет заметки к выпуску.\n---\n\nПроверка фикстуры.\n',
  'refs/checklist.md': 'Пункты проверки.\n',
};

export const clawHubManifest = Object.entries(clawHubFiles).map(
  ([path, text]) => ({
    path,
    size: Buffer.byteLength(text),
    sha256: hash('sha256', text),
  }),
);

// The fixture stores the two files above and the registry-generated version envelope.
export const clawHubZip =
  'UEsDBBQAAAAAAAAAIQDxI2NofwAAAH8AAAAIAAAAU0tJTEwubWQtLS0KbmFtZTogcmV2aWV3LWtpdApkZXNjcmlwdGlvbjog0J/RgNC+0LLQtdGA0Y/QtdGCINC30LDQvNC10YLQutC4INC6INCy0YvQv9GD0YHQutGDLgotLS0KCtCf0YDQvtCy0LXRgNC60LAg0YTQuNC60YHRgtGD0YDRiy4KUEsDBBQAAAAAAAAAIQAtdhWYHwAAAB8AAAARAAAAcmVmcy9jaGVja2xpc3QubWTQn9GD0L3QutGC0Ysg0L/RgNC+0LLQtdGA0LrQuC4KUEsDBBQAAAAAAAAAIQAT1zGRKgAAACoAAAAKAAAAX21ldGEuanNvbnsic2x1ZyI6ICJyZXZpZXcta2l0IiwgInZlcnNpb24iOiAiMS4yLjMifVBLAQIUAxQAAAAAAAAAIQDxI2NofwAAAH8AAAAIAAAAAAAAAAAAAACAAQAAAABTS0lMTC5tZFBLAQIUAxQAAAAAAAAAIQAtdhWYHwAAAB8AAAARAAAAAAAAAAAAAACAAaUAAAByZWZzL2NoZWNrbGlzdC5tZFBLAQIUAxQAAAAAAAAAIQAT1zGRKgAAACoAAAAKAAAAAAAAAAAAAACAAfMAAABfbWV0YS5qc29uUEsFBgAAAAADAAMArQAAAEUBAAAAAA==';
