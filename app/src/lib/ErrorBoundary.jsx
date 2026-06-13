import { Component } from "react";

export class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Stash on window so we can grab it from devtools / preview eval
    if (typeof window !== "undefined") {
      window.__lastBoundaryError = {
        message: error?.message,
        stack: error?.stack,
        componentStack: info?.componentStack,
      };
    }
    console.error("[ErrorBoundary]", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: "monospace", background: "#fff4f4", color: "#900", minHeight: "100vh" }}>
          <h2 style={{ fontSize: 18, marginBottom: 16 }}>Render error</h2>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
            {this.state.error?.message}
            {"\n\n"}
            {this.state.error?.stack}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            style={{ marginTop: 16, padding: "8px 16px", background: "#900", color: "#fff", border: 0, cursor: "pointer" }}
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
