import { Component } from 'react'

/** Keeps one broken page from blanking the whole app. */
export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card" style={{ textAlign: 'center', padding: 40 }}>
        <h2>This page couldn’t load</h2>
        <p className="muted mt">{String(this.state.error.message || this.state.error)}</p>
        <button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
      </div>
    )
  }
}
