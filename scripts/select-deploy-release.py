import json
import subprocess
import sys
import tomllib


def read_at(revision, path):
    return subprocess.check_output(
        ["git", "show", f"{revision}:{path}"], encoding="utf-8"
    )


def select_release(commit, event_tag):
    config = tomllib.loads(read_at(commit, "bumpthis.toml"))
    components = config["components"]
    latest = config["latest-release"]
    families = config["version-families"]
    order = [name for members in families.values() for name in members]
    if (
        set(order) != components.keys()
        or len(order) != len(components)
        or latest not in components
    ):
        raise ValueError("Invalid bumpthis component order or latest-release setting.")

    released = {}
    for name in order:
        component = components[name]
        path = f"{component['path']}/package.json"
        before = json.loads(read_at(f"{commit}^1", path))["version"]
        after = json.loads(read_at(commit, path))["version"]
        template = component["tag-template"]
        if not all(isinstance(version, str) and version for version in (before, after)):
            raise ValueError(f"Invalid package version for {name}.")
        if template.count("{version}") != 1:
            raise ValueError(f"Invalid tag template for {name}.")
        if before != after:
            released[name] = (after, template.replace("{version}", after))

    for family, members in families.items():
        versions = {released[name][0] for name in members if name in released}
        if len(versions) > 1:
            raise ValueError(f"Members of {family} released at different versions.")

    tags = {tag for _, tag in released.values()}
    if len(tags) != len(released):
        raise ValueError("Multiple released components produce the same tag.")
    if event_tag not in tags:
        raise ValueError(f"Release tag {event_tag!r} does not match a version changed by {commit}.")

    chosen = latest if latest in released else next(iter(released))
    return event_tag == released[chosen][1]


if __name__ == "__main__":
    try:
        deploy = select_release(*sys.argv[1:])
    except (KeyError, OSError, TypeError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Cannot select the deployment release: {error}")
    print(f"deploy={'true' if deploy else 'false'}")
