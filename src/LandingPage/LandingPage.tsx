import Home from "./Home";

import MiniFindService from "./MiniFindService";
import MiniAddPost from "./MiniAddPost";

// Combines the landing page sections.
function App() {
  return (
    <>
      <div id="home">
        <Home />
      </div>
      
      <MiniFindService />
      <MiniAddPost />
      <div id="contact" className="h-0" />
    </>
  );
}

export default App;
