import type { ReactNode } from "react"
import { Link } from "react-router"

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:bg-background focus:px-4 focus:py-2 focus:text-foreground"
      >
        Skip to content
      </a>

      <header className="border-b border-foreground">
        <div className="mx-auto flex w-full max-w-5xl items-center px-6 py-5 sm:px-10">
          <Link
            to="/"
            className="text-base font-bold tracking-tight uppercase hover:underline hover:underline-offset-4"
          >
            Song Insight
          </Link>
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-6 py-12 outline-none sm:px-10 sm:py-20"
      >
        {children}
      </main>
    </div>
  )
}
