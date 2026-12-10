export const ACKNOWLEDGE_AND_DELETE_SCRIPT = `
    local acknowledged = redis.call(
        "XACK",
        KEYS[1],
        ARGV[1],
        ARGV[2]
    )

    if acknowledged == 1 then

        local deleted = redis.call(
            "XDEL",
            KEYS[1],
            ARGV[2]
        )

        return { acknowledged, deleted }
    end

    return { acknowledged, 0 }
`;