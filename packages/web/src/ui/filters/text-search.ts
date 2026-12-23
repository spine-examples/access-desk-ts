/*
 * Copyright 2026 CodeMatters, Lda.
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file
 * except in compliance with the License. You may obtain a copy of the License at
 *
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions
 * and limitations under the License.
 */

/** The search of the words typed into a filter in the texts of a list. */
export const TextSearch = {
  /**
   * Checks whether a text holds the words typed into a search, ignoring case and the spaces around them.
   *
   * @param text the text to search in
   * @param words the words typed into the search
   * @returns whether the text holds the words
   */
  holds(text: string, words: string): boolean {
    return text.toLocaleLowerCase().includes(words.trim().toLocaleLowerCase());
  },
};
