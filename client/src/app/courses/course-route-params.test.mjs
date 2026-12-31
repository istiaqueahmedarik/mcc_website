import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const courseDir = path.join(__dirname, "[course_id]");
const clientDir = path.resolve(__dirname, "../../..");
const requireFromClient = createRequire(path.join(clientDir, "package.json"));
const ts = requireFromClient("typescript");

const ROUTE_FILES = [
  "layout.js",
  "page.js",
  "add_schedule/page.js",
  "edit/page.js",
  "contents/page.js",
  "peoples/page.js",
];

function createElement(type, props, ...children) {
  return {
    type,
    props: {
      ...(props || {}),
      children:
        children.length === 0
          ? props?.children
          : children.length === 1
            ? children[0]
            : children,
    },
  };
}

function walkElements(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) walkElements(item, visit);
    return;
  }
  visit(node);
  if (node.props && "children" in node.props) {
    walkElements(node.props.children, visit);
  }
}

function loadRouteModule(relativeFile, mocks) {
  const fullPath = path.join(courseDir, relativeFile);
  const source = readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: fullPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: "__createElement",
      jsxFragmentFactory: "__Fragment",
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    process: { env: { CLIENT_URL: "https://mcc.example.test" } },
    console: { log() {}, error() {}, warn() {} },
    __createElement: createElement,
    __Fragment: Symbol.for("react.fragment"),
    require: (specifier) => {
      if (specifier in mocks) return mocks[specifier];
      if (specifier === "react") {
        return {
          createElement,
          Suspense: Symbol.for("react.suspense"),
        };
      }
      if (specifier === "lucide-react") {
        return new Proxy({}, { get: (_, prop) => String(prop) });
      }
      if (specifier.startsWith("@/components/ui/")) {
        return new Proxy({}, { get: (_, prop) => String(prop) });
      }
      if (specifier.startsWith("@/components/")) {
        return { __esModule: true, default: specifier };
      }
      throw new Error(`Unexpected import "${specifier}" while testing ${relativeFile}`);
    },
  };

  vm.runInNewContext(outputText, sandbox, { filename: fullPath });
  return mod.exports.default;
}

test("all six course route files await params and contain no synchronous params destructuring", () => {
  for (const file of ROUTE_FILES) {
    const source = readFileSync(path.join(courseDir, file), "utf8");
    assert.match(
      source,
      /const\s*\{\s*course_id\s*\}\s*=\s*await\s+params\b/,
      `${file} must unwrap params with await`,
    );
    assert.doesNotMatch(
      source,
      /const\s*\{\s*course_id\s*\}\s*=\s*params\b/,
      `${file} must not destructure params synchronously`,
    );
  }
});

test("layout.js preserves Promise course_id in navigation links, CopyCourseLink, and deleteCourse action", async () => {
  const boundDeleteArgs = [];
  const deleteCourse = () => {};
  deleteCourse.bind = (thisArg, ...args) => {
    boundDeleteArgs.push({ thisArg, args });
    return "bound-delete-course";
  };

  const CourseLayout = loadRouteModule("layout.js", {
    "@/lib/action": {
      deleteCourse,
      get_with_token: async () => ({ result: [{ admin: true }] }),
    },
    "next-view-transitions": { Link: "Link" },
  });

  const tree = await CourseLayout({
    children: "body",
    params: Promise.resolve({ course_id: "42" }),
  });

  const hrefs = [];
  let copyCourseLinkProps = null;

  walkElements(tree, (el) => {
    if (el.type === "Link" && el.props?.href) {
      hrefs.push(el.props.href);
    }
    if (el.type === "@/components/courses/copyLink") {
      copyCourseLinkProps = el.props;
    }
  });

  assert.deepEqual(hrefs, [
    "/courses/42",
    "/courses/42/peoples",
    "/courses/42/contents",
    "/courses/42/edit",
    "/courses/42/add_schedule",
  ]);
  assert.equal(copyCourseLinkProps?.course_id, "42");
  assert.deepEqual(boundDeleteArgs, [{ thisArg: null, args: ["42"] }]);
});

test("page.js passes awaited course_id to getCourse and getSchedules", async () => {
  const calls = { getCourse: [], getSchedules: [] };
  const SingleCourse = loadRouteModule("page.js", {
    "@/lib/action": {
      getCourse: async (id) => {
        calls.getCourse.push(id);
        return [{ id, title: "Algorithms 101", description: "Intro" }];
      },
      getSchedules: async (id) => {
        calls.getSchedules.push(id);
        return [{ id: "s1", name: "Week 1" }];
      },
    },
    "next/navigation": {
      redirect: (target) => {
        throw new Error(`Unexpected redirect to ${target}`);
      },
    },
  });

  await SingleCourse({ params: Promise.resolve({ course_id: "42" }) });

  assert.deepEqual(calls.getCourse, ["42"]);
  assert.deepEqual(calls.getSchedules, ["42"]);
});

test("add_schedule/page.js passes awaited course_id to AddNewSchedule so schedule payload retains course_id", async () => {
  const AddSchedulePage = loadRouteModule("add_schedule/page.js", {});
  const tree = await AddSchedulePage({
    params: Promise.resolve({ course_id: "42" }),
  });

  let scheduleProps = null;
  walkElements(tree, (el) => {
    if (el.type === "@/components/courses/addNewSchedule") {
      scheduleProps = el.props;
    }
  });

  assert.equal(scheduleProps?.course_id, "42");
  assert.equal(
    JSON.stringify({ course_id: scheduleProps?.course_id, name: "Lecture 1" }),
    '{"course_id":"42","name":"Lecture 1"}',
  );
});

test("edit/page.js passes awaited course_id to getCourse and renders Edit with fetched course", async () => {
  const fetchedIds = [];
  const EditPage = loadRouteModule("edit/page.js", {
    "@/lib/action": {
      getCourse: async (id) => {
        fetchedIds.push(id);
        return [{ id, title: "Graph Theory" }];
      },
    },
  });

  const tree = await EditPage({ params: Promise.resolve({ course_id: "42" }) });

  let editProps = null;
  walkElements(tree, (el) => {
    if (el.type === "@/components/courses/edit") {
      editProps = el.props;
    }
  });

  assert.deepEqual(fetchedIds, ["42"]);
  assert.deepEqual(editProps?.course, { id: "42", title: "Graph Theory" });
});

test("contents/page.js passes awaited course_id to reads, AddContent, EditContent, and deleteCourseContent", async () => {
  const calls = { getCourseContents: [], isCourseIns: [], boundDeletes: [] };
  const deleteCourseContent = () => {};
  deleteCourseContent.bind = (thisArg, ...args) => {
    calls.boundDeletes.push({ thisArg, args });
    return "bound-delete-content";
  };

  const CourseContents = loadRouteModule("contents/page.js", {
    "@/lib/action": {
      deleteCourseContent,
      get_with_token: async () => ({ result: [{ admin: true }] }),
      getCourseContents: async (id) => {
        calls.getCourseContents.push(id);
        return [
          {
            id: "c1",
            name: "A",
            oj: "codeforces",
            problem_id: "1A",
            hints: [],
            problem_link: "https://codeforces.com/problemset/problem/1/A",
            video_link: "https://example.test/video",
            code: "",
          },
        ];
      },
      isCourseIns: async (id) => {
        calls.isCourseIns.push(id);
        return [{ count: 1 }];
      },
      getVjudgeID: async () => ({ vjudge_id: "tester" }),
      solveDetails: async () => ({ acRecords: { codeforces: ["1a"] } }),
    },
    "next-view-transitions": { Link: "Link" },
  });

  const tree = await CourseContents({
    params: Promise.resolve({ course_id: "42" }),
  });

  let addContentProps = null;
  let editContentProps = null;
  walkElements(tree, (el) => {
    if (el.type === "@/components/courses/addContent") addContentProps = el.props;
    if (el.type === "@/components/courses/editContent") editContentProps = el.props;
  });

  assert.deepEqual(calls.getCourseContents, ["42"]);
  assert.deepEqual(calls.isCourseIns, ["42"]);
  assert.equal(addContentProps?.course_id, "42");
  assert.equal(editContentProps?.course_id, "42");
  assert.deepEqual(JSON.parse(JSON.stringify(calls.boundDeletes)), [
    { thisArg: null, args: [{ content_id: "c1", course_id: "42" }] },
  ]);
});

test("peoples/page.js passes awaited course_id to getCourseIns and getCourseMems", async () => {
  const calls = { getCourseIns: [], getCourseMems: [] };
  const PeoplesPage = loadRouteModule("peoples/page.js", {
    "@/lib/action": {
      getCourseIns: async (id) => {
        calls.getCourseIns.push(id);
        return [{ full_name: "Alice", email: "alice@example.test", profile_pic: "" }];
      },
      getCourseMems: async (id) => {
        calls.getCourseMems.push(id);
        return [{ full_name: "Bob", email: "bob@example.test", profile_pic: "" }];
      },
    },
  });

  await PeoplesPage({ params: Promise.resolve({ course_id: "42" }) });

  assert.deepEqual(calls.getCourseIns, ["42"]);
  assert.deepEqual(calls.getCourseMems, ["42"]);
});
