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

import { useRequest } from "@spine-event-engine/client-react";
import { useState, useTransition, type ReactElement } from "react";
import { Navigate, useLocation } from "react-router";
import { Authentication, type Provider } from "../../api/authentication.js";
import { OpenedPage } from "../../features/session/opened-page.js";
import { useSession } from "../../features/session/session-context.js";
import { NO_ANSWER } from "../../features/session/tab-session.js";
import { Button } from "../../ui/button/button.js";
import { GoogleMark } from "../../ui/icon/google-mark.js";
import { CenteredLayout } from "../../ui/page/centered/centered-layout.js";
import { DocumentTitle } from "../../ui/page/document-title.js";
import { Notice } from "../../ui/status/notice.js";
import { StatusLine } from "../../ui/status/status-line.js";
import styles from "./sign-in.module.css";

/** What the Access Desk API calls Google. */
const GOOGLE = "google";

/**
 * Offers to sign in through each identity provider.
 *
 * Says why the person is signed out when their session ended or their sign-in
 * failed. While the Access Desk API does not answer, says only that, as nobody
 * can sign in then. Sends a signed-in person back to the page they opened, or
 * to `/`.
 *
 * With the mock of the Access Desk API, the page offers John Doe in place
 * of a provider.
 */
export function SignInPage(): ReactElement {
  const { state } = useSession();
  const location = useLocation();
  const opened = OpenedPage.fromState(location.state);
  const providers = useRequest((signal) => Authentication.providers(signal), []);
  const [problem, setProblem] = useState<string>();
  if (state.kind === "signedIn") {
    return <Navigate to={opened} replace />;
  }
  const reading = providers.status === "idle" || providers.status === "loading";
  const offered = providers.status === "success" ? providers.value : undefined;
  const shown = reading || offered !== undefined ? (problem ?? state.problem) : NO_ANSWER;
  return (
    <CenteredLayout lead="Request access to your organization's resources and follow your requests.">
      <DocumentTitle page="Sign in" />
      {shown === undefined ? null : <Notice kind="error">{shown}</Notice>}
      {reading ? <StatusLine>Loading…</StatusLine> : null}
      {offered?.map((provider) => (
        <SignInButton
          key={provider.key}
          provider={provider}
          opened={opened}
          onProblem={setProblem}
        />
      ))}
    </CenteredLayout>
  );
}

/** The props of the button that signs a person in through an identity provider. */
interface SignInButtonProps {
  /** The identity provider. */
  readonly provider: Provider;
  /** The page to open once the sign-in finishes. */
  readonly opened: string;
  /** Shows why the sign-in cannot start, or nothing as it starts anew. */
  readonly onProblem: (problem: string | undefined) => void;
}

/**
 * Draws the button that sends the browser to an identity provider, spinning until the sign-in starts.
 *
 * The button of Google is white and starts with the mark of Google.
 */
function SignInButton({ provider, opened, onProblem }: SignInButtonProps): ReactElement {
  const [starting, start] = useTransition();
  const signIn = () => {
    onProblem(undefined);
    OpenedPage.remember(opened);
    start(async () => {
      if (!(await Authentication.signIn(provider.key))) {
        onProblem(`Signing in through ${provider.label} cannot start now. Try again.`);
      }
    });
  };
  const google = provider.key === GOOGLE;
  return (
    <Button
      look={google ? "outlined" : "filled"}
      className={google ? styles.google : undefined}
      busy={starting}
      onClick={signIn}
    >
      {google && !starting ? <GoogleMark /> : null}
      Sign in with {provider.label}
    </Button>
  );
}
