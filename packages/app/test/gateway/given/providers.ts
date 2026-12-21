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

/** The picture of a Google account, as Google gives it. */
export const ACCOUNT_PICTURE = "https://lh3.googleusercontent.com/a/ACg8ocJ7maya=s96-c";

/** Addresses an identity provider may give for a picture that are not the picture of a Google account served over HTTPS. */
export const FOREIGN_PICTURES = [
  "http://lh3.googleusercontent.com/a/ACg8ocJ7maya=s96-c",
  "https://pictures.example/maya.png",
  "https://lh3.googleusercontent.com.pictures.example/a/maya",
  "https://lh3.googleusercontent.com:8443/a/ACg8ocJ7maya=s96-c",
  "https://maya@lh3.googleusercontent.com/a/ACg8ocJ7maya=s96-c",
  "javascript:alert(1)",
  "not an address",
];
