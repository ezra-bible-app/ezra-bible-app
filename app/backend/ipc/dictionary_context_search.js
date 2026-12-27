/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'came', 'felt',
  'for', 'from', 'had', 'has', 'have', 'he', 'her', 'him', 'his', 'i', 'in',
  'is', 'it', 'its', 'not', 'of', 'on', 'or', 'our', 'saw', 'shall', 'she',
  'that', 'the', 'their', 'them', 'there', 'they', 'this', 'to', 'upon', 'us',
  'was', 'we', 'were', 'when', 'which', 'who', 'will', 'with', 'you', 'your'
]);

function getWords(text) {
  const words = text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]+/gu) || [];
  return new Set(words.filter(word => word.length >= 3 && !STOP_WORDS.has(word)));
}

function parseReference(reference) {
  const match = /^([a-z0-9]+)\.(\d+)(?:\.(\d+))?$/i.exec(reference);
  return match ? {
    book: match[1].toLowerCase(),
    chapter: Number(match[2]),
    verse: match[3] ? Number(match[3]) : null
  } : null;
}

function getReferenceScore(nsi, entry, references) {
  if (references.length === 0) {
    return 0;
  }

  const attributePattern = /\bosisRef\s*=\s*["']([^"']+)["']/gi;
  let score = 0;
  let match;

  while ((match = attributePattern.exec(entry)) !== null) {
    for (const range of match[1].split(/\s+/)) {
      const endpoints = range.split('-');
      const start = parseReference(endpoints[0]);
      const end = parseReference(endpoints[1] || endpoints[0]);

      if (!start || !end || start.book !== end.book) {
        continue;
      }

      const startPosition = start.chapter * 1000 + (start.verse || 0);
      const endPosition = end.chapter * 1000 + (end.verse || 999);
      if (references.some(reference => {
        const position = reference.chapter * 1000 + reference.verse;
        return reference.book === start.book && position >= startPosition && position <= endPosition;
      })) {
        if (start.chapter === end.chapter && start.verse !== null &&
            end.verse !== null && end.verse - start.verse <= 4) {
          return 2;
        }
        score = 1;
      }
    }
  }

  const scripRefPattern = /<scripref\b[^>]*>([\s\S]*?)<\/scripref>/gi;
  const chapterPattern = new RegExp(`\\b(?:${references.map(reference => reference.chapter).join('|')})\\b`);
  const crossChapterPattern = /\d+:\d+\s*-\s*\d+:\d+/;
  const referenceIds = new Set(references.map(reference => `${reference.book}.${reference.chapter}.${reference.verse}`));

  while ((match = scripRefPattern.exec(entry)) !== null) {
    const text = match[1].replace(/<[^>]*>/g, ' ');
    if (!chapterPattern.test(text) && !crossChapterPattern.test(text)) {
      continue;
    }

    const parsed = nsi.getReferencesFromReferenceRange(text);
    if (!Array.isArray(parsed)) {
      throw new Error(`Unable to parse dictionary scripture reference: ${text}`);
    }
    if (parsed.some(reference => referenceIds.has(reference.toLowerCase()))) {
      if (parsed.length <= 5) {
        return 2;
      }
      score = 1;
    }
  }

  return score;
}

function countMatches(words, searchWords) {
  let count = 0;
  for (const word of words) {
    if (searchWords.has(word) || (word.length > 3 && searchWords.has(word + 's'))) {
      count++;
    }
  }
  return count;
}

async function findMatchingEntries(nsi, moduleCode, searchText, limit, verseReferences=[]) {
  if (typeof moduleCode !== 'string' || typeof searchText !== 'string' ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 || !Array.isArray(verseReferences)) {
    throw new TypeError('Invalid dictionary context search arguments');
  }

  const keys = nsi.getDictModuleKeys(moduleCode);
  if (!Array.isArray(keys)) {
    throw new Error(`Unable to retrieve dictionary keys for ${moduleCode}`);
  }

  const searchWords = getWords(searchText);
  const references = verseReferences.map(parseReference)
    .filter(reference => reference !== null && reference.verse !== null);
  if (searchWords.size === 0 && references.length === 0) {
    return [];
  }

  const matches = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const entry = nsi.getRawModuleEntry(moduleCode, key, false);
    if (typeof entry !== 'string') {
      console.warn(`Unable to read dictionary entry ${moduleCode}:${key}`);
      continue;
    }

    const referenceScore = getReferenceScore(nsi, entry, references);
    const keyWords = getWords(key.replace(/\((?:noun|verb|adjective|adverb|and|or|[, /-])+\)/gi, ' '));
    const keyMatches = countMatches(keyWords, searchWords);
    const titleMatches = keyWords.size > 0 && keyMatches / keyWords.size >= 0.6;
    const text = entry
      .replace(/<(?:ref|reference)\b[^>]*\bosisRef\s*=\s*["'][^"']*["'][^>]*>[\s\S]*?<\/(?:ref|reference)>/gi, ' ')
      .replace(/<scripref\b[^>]*>[\s\S]*?<\/scripref>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, ' ');
    const bodyMatches = countMatches(searchWords, getWords(text));

    if (referenceScore > 0 || titleMatches || bodyMatches >= 3) {
      matches.push({
        key,
        primary: referenceScore > 0 || titleMatches,
        score: referenceScore * 100 + (titleMatches ? 120 + keyMatches * 5 : 0) + Math.min(bodyMatches, 10)
      });
    }

    if ((i + 1) % 100 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  matches.sort((first, second) => second.score - first.score || first.key.localeCompare(second.key));
  const primaryMatches = matches.filter(match => match.primary);
  return (primaryMatches.length > 0 ? primaryMatches : matches).slice(0, limit).map(match => match.key);
}

module.exports = { findMatchingEntries };
