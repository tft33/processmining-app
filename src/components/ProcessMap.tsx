
import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ZoomInIcon, ZoomOutIcon, RefreshCwIcon, DownloadIcon } from "lucide-react";
import { ProcessMap as ProcessMapType, ProcessNode, ProcessEdge } from "@/types";
import { generateProcessMap } from "@/utils/processData";
import { EventLogEntry } from "@/types";

interface ProcessMapProps {
  eventLog: EventLogEntry[];
}

const ProcessMap: React.FC<ProcessMapProps> = ({ eventLog }) => {
  const [processMap, setProcessMap] = useState<ProcessMapType | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });
  const [svgContent, setSvgContent] = useState("");

  const NODE_RADIUS = 30;
  const NODE_COLORS = {
    start: "#22c55e", // Green
    activity: "#3b82f6", // Blue
    end: "#ef4444", // Red
  };
  
  const calculateEdgeWidth = (count: number, maxCount: number) => {
    const minWidth = 1;
    const maxWidth = 8;
    if (maxCount === 0) return minWidth;
    return minWidth + ((count / maxCount) * (maxWidth - minWidth));
  };
  
  const calculateNodeRadius = (count: number, maxCount: number) => {
    const minRadius = NODE_RADIUS;
    const maxRadius = NODE_RADIUS * 1.75;
    if (maxCount === 0) return minRadius;
    return minRadius + ((count / maxCount) * (maxRadius - minRadius));
  };

  useEffect(() => {
    setLoading(true);
    
    try {
      const map = generateProcessMap(eventLog);
      
      // Simple force-directed placement
      const nodes = [...map.nodes];
      const edges = [...map.edges];
      
      // Initialize positions
      const centerX = dimensions.width / 2;
      const centerY = dimensions.height / 2;
      const radius = Math.min(centerX, centerY) * 0.8;
      
      // Place start node on the left
      const startNode = nodes.find(node => node.type === 'start');
      if (startNode) {
        startNode.x = centerX - radius;
        startNode.y = centerY;
      }
      
      // Place end node on the right
      const endNode = nodes.find(node => node.type === 'end');
      if (endNode) {
        endNode.x = centerX + radius;
        endNode.y = centerY;
      }
      
      // Place activity nodes in a circle
      const activityNodes = nodes.filter(node => node.type === 'activity');
      activityNodes.forEach((node, index) => {
        const angle = (index / activityNodes.length) * 2 * Math.PI;
        node.x = centerX + Math.cos(angle) * (radius * 0.5);
        node.y = centerY + Math.sin(angle) * (radius * 0.5);
      });
      
      // Find max counts for scaling
      const maxNodeCount = Math.max(...nodes.map(node => node.count));
      const maxEdgeCount = Math.max(...edges.map(edge => edge.count));
      
      // Generate SVG
      const svgWidth = dimensions.width;
      const svgHeight = dimensions.height;
      
      // Draw edges first (so they appear behind nodes)
      let edgesSvg = "";
      edges.forEach(edge => {
        const source = nodes.find(node => node.id === edge.source);
        const target = nodes.find(node => node.id === edge.target);
        
        if (!source || !target || source.x === undefined || source.y === undefined || 
            target.x === undefined || target.y === undefined) {
          return;
        }
        
        const sourceRadius = calculateNodeRadius(source.count, maxNodeCount);
        const targetRadius = calculateNodeRadius(target.count, maxNodeCount);
        
        // Calculate control points for bezier curve
        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Adjust start and end points to be on the edge of the nodes
        const sourceAngle = Math.atan2(dy, dx);
        const targetAngle = Math.atan2(-dy, -dx);
        
        const sourceX = source.x + Math.cos(sourceAngle) * sourceRadius;
        const sourceY = source.y + Math.sin(sourceAngle) * sourceRadius;
        const targetX = target.x + Math.cos(targetAngle) * targetRadius;
        const targetY = target.y + Math.sin(targetAngle) * targetRadius;
        
        // Control points for the bezier curve
        const controlPointX = (sourceX + targetX) / 2;
        const controlPointY = (sourceY + targetY) / 2 - distance * 0.2;
        
        // Edge path
        const edgePath = `M${sourceX},${sourceY} Q${controlPointX},${controlPointY} ${targetX},${targetY}`;
        
        const edgeWidth = calculateEdgeWidth(edge.count, maxEdgeCount);
        const opacity = 0.4 + (edge.count / maxEdgeCount) * 0.6;
        
        // Add arrowhead
        const arrowLength = 10;
        const arrowWidth = 6;
        
        // Calculate the angle of the line at the target point
        const endPointAngle = Math.atan2(targetY - controlPointY, targetX - controlPointX);
        
        const arrowPoint1X = targetX - arrowLength * Math.cos(endPointAngle) + arrowWidth * Math.sin(endPointAngle);
        const arrowPoint1Y = targetY - arrowLength * Math.sin(endPointAngle) - arrowWidth * Math.cos(endPointAngle);
        
        const arrowPoint2X = targetX - arrowLength * Math.cos(endPointAngle) - arrowWidth * Math.sin(endPointAngle);
        const arrowPoint2Y = targetY - arrowLength * Math.sin(endPointAngle) + arrowWidth * Math.cos(endPointAngle);
        
        // Edge color based on source node type
        let edgeColor = "#3b82f6"; // Default blue
        if (source.type === 'start') {
          edgeColor = "#22c55e"; // Green
        } else if (target.type === 'end') {
          edgeColor = "#ef4444"; // Red
        }
        
        edgesSvg += `
          <path d="${edgePath}" stroke="${edgeColor}" stroke-width="${edgeWidth}" fill="none" 
                opacity="${opacity}" class="process-edge" />
          <polygon points="${targetX},${targetY} ${arrowPoint1X},${arrowPoint1Y} ${arrowPoint2X},${arrowPoint2Y}" 
                  fill="${edgeColor}" opacity="${opacity}" />
          <text x="${(sourceX + targetX) / 2}" y="${(sourceY + targetY) / 2 - 5}" 
                text-anchor="middle" font-size="10" fill="#6b7280">${edge.count}</text>
        `;
      });
      
      // Draw nodes
      let nodesSvg = "";
      nodes.forEach(node => {
        if (node.x === undefined || node.y === undefined) return;
        
        const radius = calculateNodeRadius(node.count, maxNodeCount);
        const nodeColor = NODE_COLORS[node.type];
        
        nodesSvg += `
          <g class="process-node" transform="translate(${node.x},${node.y})">
            <circle cx="0" cy="0" r="${radius}" fill="${nodeColor}" opacity="0.8" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="middle" 
                  font-size="${node.type === 'activity' ? '12' : '10'}" fill="white" font-weight="bold">
              ${node.label}
            </text>
            <text x="0" y="${radius + 15}" text-anchor="middle" font-size="10" fill="#4b5563">
              ${node.count}
            </text>
          </g>
        `;
      });
      
      const svg = `
        <svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
          <g transform="scale(${zoom})">
            <rect x="0" y="0" width="${svgWidth / zoom}" height="${svgHeight / zoom}" fill="transparent" />
            ${edgesSvg}
            ${nodesSvg}
          </g>
        </svg>
      `;
      
      setSvgContent(svg);
      setProcessMap({ nodes, edges });
    } catch (error) {
      console.error("Error generating process map:", error);
    } finally {
      setLoading(false);
    }
  }, [eventLog, dimensions.width, dimensions.height, zoom]);
  
  useEffect(() => {
    const updateDimensions = () => {
      const container = document.getElementById("process-map-container");
      if (container) {
        setDimensions({
          width: container.clientWidth,
          height: container.clientHeight,
        });
      }
    };
    
    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    
    return () => {
      window.removeEventListener("resize", updateDimensions);
    };
  }, []);
  
  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.2, 2));
  };
  
  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.2, 0.5));
  };
  
  const handleReset = () => {
    setZoom(1);
  };
  
  const downloadSvg = () => {
    if (!svgContent) return;
    
    const blob = new Blob([svgContent], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    link.download = "process_map.svg";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  };
  
  return (
    <Card className="flex-1 shadow-md overflow-hidden animate-fade-in">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Process Map</CardTitle>
            <CardDescription>
              Visual representation of your process flow
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={handleZoomOut}>
              <ZoomOutIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={handleZoomIn}>
              <ZoomInIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={handleReset}>
              <RefreshCwIcon className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={downloadSvg}>
              <DownloadIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div 
          id="process-map-container"
          className="w-full h-[calc(100vh-13rem)] overflow-hidden flex items-center justify-center"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="loading-spinner mb-4">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>
              <p className="text-muted-foreground">Generating process map...</p>
            </div>
          ) : (
            <div className="w-full h-full overflow-auto" dangerouslySetInnerHTML={{ __html: svgContent }} />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default ProcessMap;
