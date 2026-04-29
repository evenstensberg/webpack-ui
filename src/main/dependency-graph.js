// build a graph of which modules depend on which other modules
// 1 – tracks imports and code-splitting boundaries
// 2 – helps spot tightly coupled code before it becomes a problem

function flattenModules(modules, out = []) {
  for (const m of modules || []) {
    out.push(m);
    if (m.modules) flattenModules(m.modules, out);
  }
  return out;
}

// returns map of module name -> list of modules it imports
function buildDependencyMap(stats) {
  const modules = flattenModules(stats.modules);
  const dependencyMap = {};

  for (const module of modules) {
    if (!module.name) continue;

    dependencyMap[module.name] = [];

    const reasons = module.reasons || [];
    for (const reason of reasons) {
      const depName = reason.moduleName;
      if (depName && depName !== module.name) {
        dependencyMap[module.name].push({
          name: depName,
          type: reason.type || 'unknown', 
        });
      }
    }
  }

  return dependencyMap;
}

// circular deps silently break tree-shaking surface them early
function findCircularDependencies(dependencyMap) {
  const visited = new Set();
  const recursionStack = new Set();
  const cycles = [];

  function hasCycle(node, path = []) {
    visited.add(node);
    recursionStack.add(node);
    path.push(node);

    const deps = dependencyMap[node] || [];
    for (const dep of deps) {
      const depName = dep.name;

      if (!visited.has(depName)) {
        if (hasCycle(depName, [...path])) {
          return true;
        }
      } else if (recursionStack.has(depName)) {
        const cycleStart = path.indexOf(depName);
        if (cycleStart !== -1) {
          cycles.push(path.slice(cycleStart).concat([depName]));
        }
        return true;
      }
    }

    recursionStack.delete(node);
    return false;
  }

  for (const node of Object.keys(dependencyMap)) {
    if (!visited.has(node)) {
      hasCycle(node);
    }
  }

  return cycles;
}

function analyzeDependencies(stats) {
  const modules = flattenModules(stats.modules);
  const dependencyMap = buildDependencyMap(stats);
  const cycles = findCircularDependencies(dependencyMap);

  // high dep counts are a strong signal of tight coupling
  const moduleDependencyCounts = Object.entries(dependencyMap).map(([name, deps]) => ({
    name,
    dependencyCount: deps.length,
    dependencies: deps,
  }));

  moduleDependencyCounts.sort((a, b) => b.dependencyCount - a.dependencyCount);

  const importedByCount = {};
  for (const [moduleName, deps] of Object.entries(dependencyMap)) {
    for (const dep of deps) {
      importedByCount[dep.name] = (importedByCount[dep.name] || 0) + 1;
    }
  }

  const mostImported = Object.entries(importedByCount)
    .map(([name, count]) => ({ name, importedBy: count }))
    .sort((a, b) => b.importedBy - a.importedBy)
    .slice(0, 20);

  // nothing imports these,likely dead code or entry points
  const allModuleNames = new Set(modules.map(m => m.name).filter(Boolean));
  const importedModules = new Set(Object.keys(importedByCount));
  const orphanedModules = Array.from(allModuleNames)
    .filter(name => !importedModules.has(name))
    .slice(0, 20);

  return {
    summary: {
      totalModules: modules.length,
      totalDependencies: Object.values(dependencyMap).reduce((sum, deps) => sum + deps.length, 0),
      circularDependencies: cycles.length,
      orphanedModules: orphanedModules.length,
    },
    mostCoupled: moduleDependencyCounts.slice(0, 20),
    mostImported,
    orphanedModules,
    circularDependencies: cycles.slice(0, 10),
    dependencyMap,
  };
}

module.exports = { analyzeDependencies, buildDependencyMap, findCircularDependencies };
