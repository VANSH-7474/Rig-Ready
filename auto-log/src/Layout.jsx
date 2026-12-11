function Layout({ children }) {
  return (
    <div className="min-h-screen bg-neutral-900 text-neutral-100 px-6 py-8">
      <div className="max-w-5xl mx-auto">
        {children}
      </div>
    </div>
  )
}

export default Layout