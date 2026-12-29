import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import "@fontsource/anton/400.css";
import "@fontsource-variable/archivo/wght.css";
import { Footer, TopBar } from "./Brand";
import { BookPage, PlaysHome } from "./CoachPages";
import { PlaybookPage } from "./PlaybookPage";
import { useTitle } from "./ui";
import "./styles.css";

const Editor = lazy(() => import("./Editor").then((m) => ({ default: m.Editor })));

const LibraryPage = lazy(() => import("./LibraryPage").then((m) => ({ default: m.LibraryPage })));

function Privacy() {
  useTitle("Privacy");
  return (
    <section className="panel prose">
      <h1>Privacy</h1>
      <p>Players and parents don't need an account. Playbooks you save and drawings you haven't finished are kept in your own browser.</p>
      <p>When a coach signs in with Google, we receive their name, email address and profile picture from Google, and use them only to sign them in. We store the playbooks they create. We don't sell or share any of it, and there are no ads.</p>
      <p>Playbooks are unlisted, but anyone with the link can view one, so please use position numbers rather than players' names. A coach can reset a link at any time.</p>
      <p>Coaches can delete a playbook, or their account and everything in it, from the home page. Sign-in and storage are provided by Google Firebase.</p>
    </section>
  );
}

function NotFound() {
  return (
    <section className="panel">
      <h1>Page not found</h1>
      <p className="meta">Try the <Link to="/">home page</Link>.</p>
    </section>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <TopBar />
      <main className="page">
        <Suspense fallback={<p>Loading…</p>}>
          <Routes>
            <Route path="/" element={<PlaysHome />} />
            <Route path="/draw" element={<Editor />} />
            <Route path="/book" element={<BookPage />} />
            <Route path="/playbook" element={<PlaybookPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
    </BrowserRouter>
  </React.StrictMode>
);
