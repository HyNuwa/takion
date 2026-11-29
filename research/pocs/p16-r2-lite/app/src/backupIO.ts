// Backup file export (share sheet) and import (document picker). No backend involved.
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { MAX_BACKUP_FILE_CHARS } from '@takion/p16-core';

export async function shareBackupFile(json: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const date = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `takion-backup-${date}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);
  try {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save your encrypted backup file',
      UTI: 'public.json',
    });
  } finally {
    // The share target keeps its own copy; do not leave one in the cache.
    if (file.exists) file.delete();
  }
}

/** Lets the user pick a backup file. Returns null when cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (asset.size !== undefined && asset.size > MAX_BACKUP_FILE_CHARS) {
    throw new Error('This file is too large to be a backup file.');
  }
  const file = new File(asset.uri);
  try {
    return await file.text();
  } finally {
    if (file.exists) file.delete();
  }
}
