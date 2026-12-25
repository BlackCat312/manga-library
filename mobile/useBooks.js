import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import initialData from './data.json';

export const STORAGE_KEY = 'practice:manga-shelf:v1';

export default function useBooks() {
  const [books, setBooks] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const loaded = raw === null ? initialData : JSON.parse(raw);
        if (!Array.isArray(loaded)) {
          throw new Error('Некорректный формат данных');
        }
        if (active) {
          setLoadError('');
          setBooks(loaded);
        }
      } catch {
        if (active) setLoadError('Не удалось загрузить данные.');
      }
    }

    loadData();
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  function retryLoad() {
    setLoadError('');
    setBooks(null);
    setLoadAttempt((attempt) => attempt + 1);
  }

  async function saveBooks(nextBooks) {
    setSaving(true);
    setSaveError('');

    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextBooks));
      setBooks(nextBooks);
      return true;
    } catch {
      setSaveError('Не удалось сохранить изменения. Попробуйте ещё раз.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { books, loadError, retryLoad, saveBooks, saving, saveError };
}
